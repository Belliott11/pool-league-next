import { FACTORS, leagueYardstick, type Factor } from "@/lib/insight"
import { defendersOf } from "@/lib/matchupRecord"
import { sizeAllowed } from "@/lib/filters"
import { gameSides } from "@/lib/possessions"
import { solve } from "@/lib/ridge"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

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
// 23.4, 1 25.1, 2 40.6, against 26.2 for calling every game even. Rerun it when games are added.
export const PRIOR_SD = 0.5
// Share of a player's own defensive plays (shots they guarded, forced turnovers, defensive rebounds, part by part) their defense starts
// from. holdOut on 2026-12-20 at PRIOR_SD 0.5: none 23.6, a quarter 22.9, half 22.6, three quarters 22.8, all 23.5. (Starting from
// their Points-added defense as one number gave 22.4 at half, about the same; part by part lets the parts add back to the net.) Offense
// starts at zero: Points added credits a make's whole value to the shooter, which the team margin shares out (half 24.9, all 29.3).
// Expected net (net less shot making) called the same held-out games 23.1 at half, so it shows the net without the luck of makes rather
// than a better forecast yet.
export const BOX_DEF = 0.5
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
  parts: PartSplit // the net split by part (they add back to off and def)
  expected: number // net less shot making
}

const counts = (g: Game) => g.scoringEvents.length > 0 && !g.liveInProgress && !g.stoppedEarly && !g.test && sizeAllowed(g)


// The parts (asked 2026-12-20, "do all but make sure none are redundant"): each side's points a trip split the way What decided games
// splits a margin (insight.ts FACTORS): shot quality (the league's points for the shots it took, the yardstick), shot making (points
// beyond that), turnovers and offensive rebounds (each worth the league's points a shot), and everything else (free throws, plays not
// logged). Every part is fitted the same way, and since the fit is linear the parts add back to the net exactly. Shot making is the
// part most like luck in a few games, so net less making is the expected net. This replaces a separate rebounding rating: the
// offensive rebounds part is it, with teammates and opponents taken out.
export type Part = Factor
export const PARTS = FACTORS
export type PartSplit = Record<Part, { off: number; def: number }>

interface SideRow { off: string[]; def: string[]; trips: number; pts: number; y: Record<Part, number> }

const zero = (): Record<Part, number> => ({ quality: 0, making: 0, turnovers: 0, rebounds: 0, other: 0 })
const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3

function sidesOf(state: PooleanState) {
  const expect = leagueYardstick(state)
  const raw: { off: string[]; def: string[]; trips: number; pts: number; shots: number; spts: number; xpts: number; tov: number; oreb: number; misses: number }[] = []
  const own = new Map<string, Record<Part, number>>() // each defender's own plays by part, to start their defense from
  const ownPlays: { id: string; part: Part; v: number; w: number }[] = []
  let sq = 0
  for (const g of state.games) {
    if (!counts(g)) continue
    const { a, b } = gameSides(g)
    if (a.trips === 0 || b.trips === 0) continue
    const A = [...new Set(g.teamA)], B = [...new Set(g.teamB)]
    const t = [
      { off: A, def: B, trips: a.trips, pts: a.pts, shots: 0, spts: 0, xpts: 0, tov: 0, oreb: 0, misses: 0 },
      { off: B, def: A, trips: b.trips, pts: b.pts, shots: 0, spts: 0, xpts: 0, tov: 0, oreb: 0, misses: 0 },
    ]
    const sideOf = (id: string | null | undefined) => (!id ? null : A.includes(id) ? 0 : B.includes(id) ? 1 : null)
    const outs = new Set(g.turnoverEvents.map((x) => x.missEventId).filter(Boolean))
    for (const e of g.scoringEvents) {
      const i = sideOf(e.scorerId)
      if (i === null) continue
      if (e.made !== false) sq += e.points * e.points
      if (!isShot(e)) continue
      const s = t[i]
      const p = e.made !== false ? e.points : 0
      const x = expect(e)
      s.shots++
      s.spts += p
      s.xpts += x
      const guards = defendersOf(g, e).filter((d) => sideOf(d) === 1 - i)
      for (const d of guards) ownPlays.push({ id: d, part: "quality", v: x, w: 1 / guards.length }, { id: d, part: "making", v: p - x, w: 1 / guards.length })
      if (e.made === false && !outs.has(e.id) && !e.turnoverEventId) {
        s.misses++
        if (e.rebounderId && sideOf(e.rebounderId) === i) s.oreb++
        else if (e.rebounderId && sideOf(e.rebounderId) === 1 - i) ownPlays.push({ id: e.rebounderId, part: "rebounds", v: 1, w: 1 })
      }
    }
    const onShot = new Set(g.scoringEvents.map((e) => e.turnoverEventId).filter(Boolean))
    const steals = new Map(g.stealEvents.map((x) => [x.id, x]))
    for (const x of g.turnoverEvents) {
      const i = sideOf(x.playerId)
      if (i === null || x.missEventId || onShot.has(x.id)) continue
      t[i].tov++
      const forcer = (x.stealEventId ? steals.get(x.stealEventId)?.playerId : null) ?? x.opponentId
      if (forcer && sideOf(forcer) === 1 - i) ownPlays.push({ id: forcer, part: "turnovers", v: 1, w: 1 })
    }
    raw.push(...t)
  }
  const sum = (f: (r: (typeof raw)[number]) => number) => raw.reduce((n, r) => n + f(r), 0)
  const T = sum((r) => r.trips), S = sum((r) => r.shots)
  const L = {
    pts: T ? sum((r) => r.pts) / T : 0,
    shots: T ? S / T : 0,
    pps: S ? sum((r) => r.spts) / S : 0,
    tov: T ? sum((r) => r.tov) / T : 0,
    oreb: T ? sum((r) => r.oreb) / T : 0,
    keep: sum((r) => r.misses) ? sum((r) => r.oreb) / sum((r) => r.misses) : 0,
  }
  // Each side's parts, points a trip; "other" is whatever the four leave, so they add to points a trip less shots x points a shot.
  const parts = raw.map((r) => {
    const per = r.shots / r.trips
    const quality = per * (r.shots ? r.xpts / r.shots - L.pps : 0)
    const making = per * (r.shots ? (r.spts - r.xpts) / r.shots : 0)
    const turnovers = -(r.tov / r.trips - L.tov) * L.pps
    const rebounds = (r.oreb / r.trips - L.oreb) * L.pps
    const other = r.pts / r.trips - L.shots * L.pps - quality - making - turnovers - rebounds
    return { quality, making, turnovers, rebounds, other }
  })
  // Centred on the league (weighed by trips), so the parts add to the side's points a trip less the league's.
  const mean = zero()
  raw.forEach((r, k) => { for (const f of PARTS) mean[f] += (parts[k][f] * r.trips) / T })
  const sides: SideRow[] = raw.map((r, k) => {
    const y = zero()
    for (const f of PARTS) y[f] = parts[k][f] - mean[f]
    return { off: r.off, def: r.def, trips: r.trips, pts: r.pts, y }
  })
  // A defender's own plays in points: a guarded shot by what it was worth against the league's shot (quality) and what went in beyond
  // that (making); a forced turnover a shot the other team never took; a defensive rebound a miss they did not keep, at the league's
  // rate of keeping one. Positive is good.
  for (const p of ownPlays) {
    const o = own.get(p.id) ?? own.set(p.id, zero()).get(p.id)!
    const v = p.part === "quality" ? -(p.v - L.pps) : p.part === "making" ? -p.v : p.part === "turnovers" ? L.pps : L.keep * L.pps
    o[p.part] += v * p.w
  }
  return { sides, league: L.pts, s2: Math.max(sq / T - L.pts * L.pts, 0.25), own, T }
}
export function netRating(state: PooleanState, min = MIN_GAMES, prior = PRIOR_SD, box: boolean | number = true): { rows: NetRow[]; league: number } {
  const { sides, league, s2, own, T } = sidesOf(state)
  if (T === 0) return { rows: [], league: 0 }
  const lambda = s2 / (prior / PER) ** 2 // in trips
  const ids = [...new Set(sides.flatMap((s) => s.off))].sort()
  const at = new Map(ids.map((id, i) => [id, i]))
  const n = ids.length * 2 // offense i, defense (points allowed above the league) ids.length + i
  const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? lambda : 0)))
  const bv = Object.fromEntries(PARTS.map((f) => [f, new Array<number>(n).fill(0)])) as Record<Part, number[]>
  // Where each player's defense starts (asked 2026-12-20, "at least until a greater sample size"): BOX_DEF of their own defensive
  // plays per trip they faced, part by part, instead of zero. Plus-minus only knows who was in the game, so a stopper paired twice with
  // weak defenders would share their blame; their own plays say otherwise. The games' pull grows with every trip, so the starting point
  // matters less as the sample grows. Offense starts at zero.
  const boxDef = box === true ? BOX_DEF : box === false ? 0 : box
  if (boxDef) {
    const faced = new Map<string, number>()
    for (const s of sides) for (const id of s.def) faced.set(id, (faced.get(id) ?? 0) + s.trips)
    for (const [id, o] of own) {
      const i = at.get(id), f = faced.get(id)
      if (i === undefined || !f) continue
      for (const p of PARTS) bv[p][ids.length + i] += boxDef * lambda * (-o[p] / f)
    }
  }
  for (const s of sides) {
    const cols = [...s.off.map((id) => at.get(id)!), ...s.def.map((id) => ids.length + at.get(id)!)]
    for (const i of cols) {
      for (const p of PARTS) bv[p][i] += s.trips * s.y[p]
      for (const j of cols) A[i][j] += s.trips
    }
  }
  const { inv } = solve(A, bv.quality)
  const xs = Object.fromEntries(PARTS.map((p) => [p, inv.map((row) => row.reduce((acc, v, k) => acc + v * bv[p][k], 0))])) as Record<Part, number[]>
  const games = new Map<string, number>(), trips = new Map<string, number>(), mine = new Map<string, number>(), theirs = new Map<string, number>(), theirTrips = new Map<string, number>()
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v)
  sides.forEach((s, k) => {
    for (const id of s.off) {
      add(trips, id, s.trips)
      add(mine, id, s.pts)
      if (k % 2 === 0) add(games, id, 1)
    }
    for (const id of s.def) {
      add(theirs, id, s.pts)
      add(theirTrips, id, s.trips)
      if (k % 2 === 0) add(games, id, 1)
    }
  })
  const rows = ids
    .filter((id) => (games.get(id) ?? 0) >= min)
    .map((id) => {
      const i = at.get(id)!, j = ids.length + i
      const parts = Object.fromEntries(PARTS.map((p) => [p, { off: xs[p][i] * PER, def: -xs[p][j] * PER }])) as PartSplit
      const off = PARTS.reduce((acc, p) => acc + parts[p].off, 0)
      const def = PARTS.reduce((acc, p) => acc + parts[p].def, 0)
      const net = off + def
      const sd = Math.sqrt(Math.max(s2 * (inv[i][i] + inv[j][j] - 2 * inv[i][j]), 0)) * PER
      const raw = ((mine.get(id)! / trips.get(id)!) - (theirs.get(id)! / theirTrips.get(id)!)) * PER
      const expected = net - parts.making.off - parts.making.def
      return { id, games: games.get(id)!, trips: trips.get(id)!, off, def, net, lo: net - RANGE_Z * sd, hi: net + RANGE_Z * sd, raw, parts, expected }
    })
    .sort((a, b) => b.net - a.net || b.trips - a.trips)
  return { rows, league: league * PER }
}


/** Each counted game's margin per PER trips called from a fit on every other game, against calling it even: squared miss per trip. */
export function holdOut(state: PooleanState, prior = PRIOR_SD, box: boolean | number = true, use: "net" | "expected" = "net"): { games: number; fit: number; even: number } {
  let err = 0, base = 0, w = 0, games = 0
  for (const g of state.games) {
    if (!counts(g)) continue
    const { a, b } = gameSides(g)
    if (!a.trips || !b.trips) continue
    const by = new Map(netRating({ ...state, games: state.games.filter((x) => x !== g) }, 1, prior, box).rows.map((r) => [r.id, use === "net" ? r.net : r.expected]))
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
