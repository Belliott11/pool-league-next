import { pointsAdded } from "@/lib/epa"
import { sizeAllowed } from "@/lib/filters"
import { gameSides } from "@/lib/possessions"
import type { Game, PooleanState } from "@/lib/types"

// Adjusted net rating (asked 2026-12-20, "could we from this extrapolate net rating?"): each player's effect on their team's points
// scored and allowed per PER trips, with teammates and opponents taken out, the NBA's regularized plus-minus. Nobody subs, so a
// player is on the floor for every trip of their team's game, and each side of each filmed game is one row: the side's points a trip
// against the league's, on the two or three players who had the ball (their offense) and the ones guarding them (their defense). All
// players are fitted at once by ridge regression, each row weighed by its trips, and every rating leans toward zero as if each player
// had a prior spread of PRIOR_SD points per PER trips on each side, so a player seen for a few games stays near average. The range is
// the middle 80% (RANGE_Z) of what the fit allows. Lineup lab (lineupLab.ts) gives raw group numbers; this splits them by player.

export const PER = 10
// Points per PER trips a player is expected to move each side by, one spread either way. Chosen by `holdOut` on 2026-12-20 (each of
// the 6 filmed even-team games called from all the others, squared miss per trip, no starting point): 0.25 gave 25.2, 0.5 23.6, 0.75
// 23.4, 1 25.1, 2 40.6, against 26.2 for calling every game even; with defense starting from Points added, 0.5 22.4 and 0.75 23.3.
// Rerun it when games are added.
export const PRIOR_SD = 0.5
export const BOX_DEF = 0.5 // share of a player's own Points-added defense their defense starts from
export const BOX_OFF = 0 // the same for offense
export const MIN_GAMES = 2
export const THIN = 60 // trips on offense under which a row is in italics
export const RANGE_Z = 1.28

export interface NetRow {
  id: string
  games: number
  trips: number // their team's trips
  off: number // points a PER trips added on offense
  def: number // points a PER trips saved on defense (positive is good)
  net: number // off + def
  lo: number
  hi: number
  raw: number // their team's points less the other team's, per PER trips, unadjusted
}

const counts = (g: Game) => g.scoringEvents.length > 0 && !g.liveInProgress && !g.stoppedEarly && !g.test && sizeAllowed(g)

/** Solves A x = b for a symmetric positive definite A (Cholesky), and gives A's inverse too. */
function solve(A: number[][], b: number[]): { x: number[]; inv: number[][] } {
  const n = b.length
  const L = A.map(() => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j]
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j]
    }
  const back = (v: number[]) => {
    const y = new Array<number>(n)
    for (let i = 0; i < n; i++) { let s = v[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i] }
    const x = new Array<number>(n)
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i] }
    return x
  }
  const cols = Array.from({ length: n }, (_, j) => back(Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))))
  return { x: back(b), inv: cols }
}

export function netRating(state: PooleanState, min = MIN_GAMES, prior = PRIOR_SD, box = true): { rows: NetRow[]; league: number } {
  const sides: { off: string[]; def: string[]; trips: number; pts: number }[] = []
  let lt = 0, lp = 0, sq = 0
  for (const g of state.games) {
    if (!counts(g)) continue
    const { a, b } = gameSides(g)
    if (a.trips === 0 || b.trips === 0) continue
    const A = [...new Set(g.teamA)], B = [...new Set(g.teamB)]
    sides.push({ off: A, def: B, trips: a.trips, pts: a.pts }, { off: B, def: A, trips: b.trips, pts: b.pts })
    lt += a.trips + b.trips
    lp += a.pts + b.pts
    for (const e of g.scoringEvents) if (e.made !== false && (g.teamA.includes(e.scorerId) || g.teamB.includes(e.scorerId))) sq += e.points * e.points
  }
  if (lt === 0) return { rows: [], league: 0 }
  const league = lp / lt
  // A trip's points spread (a trip scores 0, 2 or 3, plus the odd free throw): sets how much one row tells, and so how far it leans.
  const s2 = Math.max(sq / lt - league * league, 0.25)
  const lambda = s2 / (prior / PER) ** 2 // in trips
  const ids = [...new Set(sides.flatMap((s) => s.off))].sort()
  const at = new Map(ids.map((id, i) => [id, i]))
  const n = ids.length * 2 // offense i, defense (points allowed above the league) ids.length + i
  const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? lambda : 0)))
  const bv = new Array<number>(n).fill(0)
  // Where each player's defense starts (asked 2026-12-20, "at least until a greater sample size"): BOX_DEF of their own Points-added
  // defense (epa.ts: shots they guarded, defensive rebounds, forced turnovers) per trip they faced, instead of zero. Plus-minus only
  // knows who was in the game, so a stopper paired twice with weak defenders would share their blame; their own plays say otherwise.
  // The games' pull grows with every trip, so the starting point matters less as the sample grows. Offense starts at BOX_OFF of theirs.
  // Chosen by `holdOut` on 2026-12-20 (6 even games, prior 0.5): no starting point 23.6, defense at half 22.4, all 23.2, a quarter
  // 22.7; offense at half 24.9 and all 29.3 (Points added already credits a make's whole value to the shooter, which the team margin
  // shares out), so offense starts at zero.
  if (box && (BOX_DEF || BOX_OFF)) {
    const teamTrips = new Map<string, number>(), faced = new Map<string, number>()
    for (const s of sides) {
      for (const id of s.off) teamTrips.set(id, (teamTrips.get(id) ?? 0) + s.trips)
      for (const id of s.def) faced.set(id, (faced.get(id) ?? 0) + s.trips)
    }
    for (const r of pointsAdded(state).rows) {
      const i = at.get(r.id)
      if (i === undefined) continue
      const p = r.parts
      if (BOX_OFF && teamTrips.get(r.id)) bv[i] += BOX_OFF * lambda * ((p.shots + p.passes + p.turnovers + p.boards) / teamTrips.get(r.id)!)
      if (BOX_DEF && faced.get(r.id)) bv[ids.length + i] += BOX_DEF * lambda * (-p.defense / faced.get(r.id)!)
    }
  }
  for (const s of sides) {
    const cols = [...s.off.map((id) => at.get(id)!), ...s.def.map((id) => ids.length + at.get(id)!)]
    const y = s.pts / s.trips - league // points a trip above the league
    for (const i of cols) {
      bv[i] += s.trips * y
      for (const j of cols) A[i][j] += s.trips
    }
  }
  const { x, inv } = solve(A, bv)
  const sd2 = s2 // per-trip variance: the coefficients' covariance is s2 times A's inverse
  const games = new Map<string, number>(), trips = new Map<string, number>(), mine = new Map<string, number>(), theirs = new Map<string, number>(), theirTrips = new Map<string, number>()
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v)
  sides.forEach((s) => {
    for (const id of s.off) {
      add(trips, id, s.trips)
      add(mine, id, s.pts)
    }
    for (const id of s.def) { add(theirs, id, s.pts); add(theirTrips, id, s.trips) }
  })
  // Two rows a game, so a player's games are counted from the first side of each.
  for (const id of ids) games.set(id, sides.filter((s, k) => k % 2 === 0 && (s.off.includes(id) || s.def.includes(id))).length)
  const rows = ids
    .filter((id) => (games.get(id) ?? 0) >= min)
    .map((id) => {
      const i = at.get(id)!, j = ids.length + i
      const off = x[i] * PER, def = -x[j] * PER, net = off + def
      const sd = Math.sqrt(Math.max(sd2 * (inv[i][i] + inv[j][j] - 2 * inv[i][j]), 0)) * PER
      const raw = ((mine.get(id)! / trips.get(id)!) - (theirs.get(id)! / theirTrips.get(id)!)) * PER
      return { id, games: games.get(id)!, trips: trips.get(id)!, off, def, net, lo: net - RANGE_Z * sd, hi: net + RANGE_Z * sd, raw }
    })
    .sort((a, b) => b.net - a.net || b.trips - a.trips)
  return { rows, league: league * PER }
}

/** Each counted game's margin per PER trips called from a fit on every other game, against calling it even: squared miss per trip. */
export function holdOut(state: PooleanState, prior = PRIOR_SD, box = true): { games: number; fit: number; even: number } {
  let err = 0, base = 0, w = 0, games = 0
  for (const g of state.games) {
    if (!counts(g)) continue
    const { a, b } = gameSides(g)
    if (!a.trips || !b.trips) continue
    const by = new Map(netRating({ ...state, games: state.games.filter((x) => x !== g) }, 1, prior, box).rows.map((r) => [r.id, r.net]))
    const sum = (team: string[]) => [...new Set(team)].reduce((s, id) => s + (by.get(id) ?? 0), 0)
    const m = (a.pts / a.trips - b.pts / b.trips) * PER
    const wt = a.trips + b.trips
    err += wt * (m - (sum(g.teamA) - sum(g.teamB))) ** 2
    base += wt * m * m
    w += wt
    games++
  }
  return { games, fit: w ? err / w : 0, even: w ? base / w : 0 }
}
