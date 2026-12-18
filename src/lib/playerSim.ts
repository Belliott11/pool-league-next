import { hash, rng } from "@/lib/dreamMatchup"
import { isFilmed } from "@/lib/filmed"
import { filters, sizeAllowed } from "@/lib/filters"
import { liveTargetOf } from "@/lib/live"
import { backtestPick } from "@/lib/matchup"
import { defendersOf } from "@/lib/matchupRecord"
import { gameOver } from "@/lib/race"
import { CLOSE } from "@/lib/shotQuality"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// The player sim (asked 2026-12-18: "could we use this sim style to optimize our dream games and odds?", then "Yes" to building it as a
// challenger). The read and the dream matchup work from the top down: a team chance first, the game played to fit it. This works from the
// bottom up: every player gets six ratings from the filmed games, each leaned toward the league by a few shots or games, and a game is
// played trip by trip under our rules (to the target, win by 2, 2s and 3s, the ball to the team scored on), many times over, so the chance
// comes out of who is on the floor and who guards whom.
//   inside     close 2s (within CLOSE of the rim, or a dunk) made, against the league's, on the log-odds scale
//   shooting   far 2s and 3s made, the same way
//   perimeter  far 2s and 3s made by the shooters they guarded (defendersOf), against the league's
//   rim        close 2s made by the shooters they guarded (blocks are misses, so they count here)
//   handle     live-ball turnovers per touch (a touch is a shot or a live-ball turnover)
//   boards     offensive rebounds per miss by their team, the stand-in for size (nothing measures height)
// Plus each player's share of the team's touches and their mix of close 2s, far 2s and 3s. A shot nobody guards (the bigger team has a
// spare player) gets the league's open-shot edge. It is a challenger only: simCheck calls every filmed game from earlier nights only and
// scores it against the read; the dream matchup shows its number and leans on it only once it wins over READY games.

export const LEAN_SHOTS = 40 // a make rating leans on the league as if the player had this many more shots at the league's rate. At 15
// the sim was far too sure (2026-12-18, 7 calls: 1.05 log loss, 30 gave 0.89, 60 0.79, the read 0.76, a coin 0.69); 7 games cannot pick
// the setting, so this is a middle value (0.84 then) until simCheck has READY games
export const LEAN_TOUCHES = 20
export const LEAN_MISSES = 20
export const LEAN_GAMES = 3 // a player's share of touches leans on an even share by this many games
export const RUNS = 10000
export const CHECK_RUNS = 2000
export const READY = 20 // filmed games the sim must have called, beating the read, before the dream matchup leans on it

type Kind = "close" | "far" | "three"
export interface SimRating {
  id: string
  games: number
  inside: number // log-odds offsets
  shooting: number
  perimeter: number
  rim: number
  handle: number // live-ball turnovers per touch
  boards: number // offensive rebounds per miss by their team
  usage: number // touches a game
  mix: Record<Kind, number>
  shots: number
}
export interface SimModel {
  ratings: Map<string, SimRating>
  league: { make: Record<Kind, number>; openEdge: Record<Kind, number>; handle: number; keep: number; oob2: number; oob3: number; usage: number; boards: number; mix: Record<Kind, number> }
}

const logit = (p: number) => Math.log(Math.min(0.999, Math.max(0.001, p)) / (1 - Math.min(0.999, Math.max(0.001, p))))
const sig = (z: number) => 1 / (1 + Math.exp(-z))
const finished = (g: Game) => isFilmed(g) && !g.stoppedEarly && (g.winner === "A" || g.winner === "B")
const kindOf = (e: ScoringEvent): Kind | null => {
  if (e.points === 3) return "three"
  if (e.points !== 2) return null
  if (e.shotType === "dunk" || e.dunk) return "close"
  if (!e.shotLocation) return "far"
  return Math.hypot(e.shotLocation.x - 50, e.shotLocation.y) <= CLOSE ? "close" : "far"
}
const isMade = (e: ScoringEvent) => e.made !== false
const isOpen = (e: ScoringEvent) => ["none", "light", "beat"].includes(e.contestLevel ?? "")
const leaned = (made: number, n: number, p: number, lean: number) => logit((made + lean * p) / (n + lean)) - logit(p)

/** Every player's six ratings from the filmed games given (every finished filmed game unless the caller narrows them). */
export function simModel(games: Game[], LEAN = LEAN_SHOTS): SimModel {
  const films = games.filter(finished)
  const k3 = (): Record<Kind, number> => ({ close: 0, far: 0, three: 0 })
  const made = k3(), took = k3(), openMade = k3(), openTook = k3()
  let tos = 0, touches = 0, misses2 = 0, misses3 = 0, out2 = 0, out3 = 0, kept = 0, lostMiss = 0
  type Acc = { games: number; made: Record<Kind, number>; took: Record<Kind, number>; gMadeClose: number; gTookClose: number; gMadeFar: number; gTookFar: number; tos: number; touches: number; boards: number; teamMisses: number }
  const acc = new Map<string, Acc>()
  const of = (id: string) => acc.get(id) ?? acc.set(id, { games: 0, made: k3(), took: k3(), gMadeClose: 0, gTookClose: 0, gMadeFar: 0, gTookFar: 0, tos: 0, touches: 0, boards: 0, teamMisses: 0 }).get(id)!
  let playerGames = 0
  for (const g of films) {
    const side = (id: string) => (g.teamA.includes(id) ? "A" : g.teamB.includes(id) ? "B" : null)
    for (const id of [...g.teamA, ...g.teamB]) (of(id).games++, playerGames++)
    const outs = new Set(g.turnoverEvents.map((t) => t.missEventId).filter(Boolean))
    const onShot = new Set(g.scoringEvents.map((e) => e.turnoverEventId).filter(Boolean))
    const missesBy = { A: 0, B: 0 }
    for (const e of g.scoringEvents) {
      const k = kindOf(e)
      if (!k) continue
      const s = side(e.scorerId)
      const a = of(e.scorerId)
      took[k]++; a.took[k]++; a.touches++; touches++
      if (isMade(e)) (made[k]++, a.made[k]++)
      if (isOpen(e)) (openTook[k]++, isMade(e) && openMade[k]++)
      for (const d of defendersOf(g, e)) {
        const dd = of(d)
        if (k === "close") (dd.gTookClose++, isMade(e) && dd.gMadeClose++)
        else (dd.gTookFar++, isMade(e) && dd.gMadeFar++)
      }
      if (isMade(e)) continue
      if (s) missesBy[s]++
      if (k === "three") (misses3++, outs.has(e.id) && out3++)
      else (misses2++, outs.has(e.id) && out2++)
      if (e.rebounderId && !e.turnoverEventId && side(e.rebounderId) === s) (kept++, of(e.rebounderId).boards++)
      else lostMiss++
    }
    for (const id of g.teamA) of(id).teamMisses += missesBy.A
    for (const id of g.teamB) of(id).teamMisses += missesBy.B
    for (const t of g.turnoverEvents) {
      if (t.missEventId || onShot.has(t.id)) continue
      tos++; touches++
      const a = of(t.playerId)
      a.tos++; a.touches++
    }
  }
  const all = took.close + took.far + took.three
  const rate = (m: number, n: number, d: number) => (n ? m / n : d)
  const make = { close: rate(made.close, took.close, 0.55), far: rate(made.far, took.far, 0.4), three: rate(made.three, took.three, 0.3) }
  const openEdge = {
    close: leaned(openMade.close, openTook.close, make.close, LEAN),
    far: leaned(openMade.far, openTook.far, make.far, LEAN),
    three: leaned(openMade.three, openTook.three, make.three, LEAN),
  }
  const mix = all ? { close: took.close / all, far: took.far / all, three: took.three / all } : { close: 0.4, far: 0.35, three: 0.25 }
  const handle = rate(tos, touches, 0.1)
  const keep = rate(kept, kept + lostMiss, 0.2)
  const usage = rate(touches, playerGames, 8)
  const teamSize = films.length ? films.reduce((n, g) => n + (g.teamA.length + g.teamB.length) / 2, 0) / films.length : 2.5
  const boards = keep / teamSize
  const league = { make, openEdge, handle, keep, oob2: rate(out2, misses2, 0.21), oob3: rate(out3, misses3, 0.44), usage, boards, mix }
  const ratings = new Map<string, SimRating>()
  for (const [id, a] of acc) {
    const shots = a.took.close + a.took.far + a.took.three
    const farTook = a.took.far + a.took.three, farMade = a.made.far + a.made.three
    const farRate = (make.far * took.far + make.three * took.three) / Math.max(1, took.far + took.three)
    ratings.set(id, {
      id,
      games: a.games,
      shots,
      inside: leaned(a.made.close, a.took.close, make.close, LEAN),
      shooting: leaned(farMade, farTook, farRate, LEAN),
      perimeter: leaned(a.gMadeFar, a.gTookFar, farRate, LEAN),
      rim: leaned(a.gMadeClose, a.gTookClose, make.close, LEAN),
      handle: (a.tos + LEAN_TOUCHES * handle) / (a.touches + LEAN_TOUCHES),
      boards: (a.boards + LEAN_MISSES * boards) / (a.teamMisses + LEAN_MISSES),
      usage: (a.touches + LEAN_GAMES * usage) / (a.games + LEAN_GAMES),
      mix: {
        close: (a.took.close + LEAN * mix.close) / (shots + LEAN),
        far: (a.took.far + LEAN * mix.far) / (shots + LEAN),
        three: (a.took.three + LEAN * mix.three) / (shots + LEAN),
      },
    })
  }
  return { ratings, league }
}

/** A player with no film plays as the league's average player. */
export function ratingOf(m: SimModel, id: string): SimRating {
  return m.ratings.get(id) ?? { id, games: 0, shots: 0, inside: 0, shooting: 0, perimeter: 0, rim: 0, handle: m.league.handle, boards: m.league.boards, usage: m.league.usage, mix: m.league.mix }
}

// One side ready to play: who gets the ball (cumulative shares of touches), each player's turnover chance and shot mix (cumulative), and
// the make chance of each kind of shot against each defender (the last column is a shot nobody guards).
interface Side { cum: number[]; handle: number[]; mix: number[][]; make: number[][][]; keep: number }
const KINDS: Kind[] = ["close", "far", "three"]
function prepare(m: SimModel, off: SimRating[], def: SimRating[]): Side {
  const total = off.reduce((s, r) => s + Math.max(1e-6, r.usage), 0)
  let at = 0
  return {
    cum: off.map((r) => (at += Math.max(1e-6, r.usage)) / total),
    handle: off.map((r) => r.handle),
    mix: off.map((r) => { const t = r.mix.close + r.mix.far + r.mix.three; return [r.mix.close / t, (r.mix.close + r.mix.far) / t] }),
    make: off.map((r) => KINDS.map((k) => {
      const base = logit(m.league.make[k]) + (k === "close" ? r.inside : r.shooting)
      return [...def.map((d) => sig(base + (k === "close" ? d.rim : d.perimeter))), sig(base + m.league.openEdge[k])]
    })),
    keep: Math.min(0.6, off.reduce((s, r) => s + r.boards, 0)),
  }
}

/** One game played trip by trip; returns the winning side. */
export function simGame(m: SimModel, teamA: string[], teamB: string[], target: number, rand: () => number): "A" | "B" {
  const rA = teamA.map((id) => ratingOf(m, id)), rB = teamB.map((id) => ratingOf(m, id))
  return playSides(m, prepare(m, rA, rB), prepare(m, rB, rA), rA.length, rB.length, target, rand)
}

function playSides(m: SimModel, A: Side, B: Side, nA: number, nB: number, target: number, rand: () => number): "A" | "B" {
  let a = 0, b = 0
  let ballA = rand() < 0.5
  for (let trip = 0; trip < 600 && !gameOver(a, b, target); trip++) {
    const side = ballA ? A : B
    const nOff = ballA ? nA : nB, nDef = ballA ? nB : nA
    const spare = nOff > nDef ? (nOff - nDef) / nOff : 0
    let scored = 0
    for (let tries = 0; tries < 10; tries++) {
      const r = rand()
      let p = 0
      while (p < side.cum.length - 1 && r > side.cum[p]) p++
      if (rand() < side.handle[p]) break // a live-ball turnover
      const rk = rand()
      const k = rk < side.mix[p][0] ? 0 : rk < side.mix[p][1] ? 1 : 2
      const d = spare && rand() < spare ? nDef : Math.floor(rand() * nDef)
      if (rand() < side.make[p][k][d]) { scored = k === 2 ? 3 : 2; break }
      if (rand() < (k === 2 ? m.league.oob3 : m.league.oob2)) break
      if (rand() >= side.keep) break
    }
    if (ballA) a += scored
    else b += scored
    ballA = !ballA
  }
  return a > b ? "A" : "B"
}

/** Team A's chance over `runs` games, seeded so the same matchup gives the same number everywhere. */
export function simChance(m: SimModel, teamA: string[], teamB: string[], target: number, runs = RUNS, seed = 1): number {
  const rand = rng(seed)
  const rA = teamA.map((id) => ratingOf(m, id)), rB = teamB.map((id) => ratingOf(m, id))
  const A = prepare(m, rA, rB), B = prepare(m, rB, rA)
  let wins = 0
  for (let i = 0; i < runs; i++) if (playSides(m, A, B, rA.length, rB.length, target, rand) === "A") wins++
  return wins / runs
}

// ---------- Does it call games better than the read? ----------
export interface SimCall { gameId: string; date: string; sim: number; read: number; y: number }
export interface SimCheck { calls: SimCall[]; games: number; simLoss: number; readLoss: number; simRight: number; readRight: number; ready: boolean }
const loss = (p: number, y: number) => -Math.log(Math.min(0.99, Math.max(0.01, y ? p : 1 - p)))

// Ratings come from the games the Filters menu's team sizes allow: even teams only by default (Ben, 2026-12-18: "use player evals from
// only even games"), since a spare player makes everyone on the bigger side look a better shooter and handler than they are. Caches keep
// the filters they were worked out under, as the other newer models do.
const filterKey = () => JSON.stringify(filters())
const checkCache = new WeakMap<PooleanState, { key: string; out: SimCheck }>()
/** Every finished filmed game with an earlier filmed night the filters allow, called by the sim from those earlier games only and by the
 * read. Every game is called, uneven ones too (a model check), only the ratings follow the filters. */
export function simCheck(state: PooleanState, runs = CHECK_RUNS): SimCheck {
  const kept = checkCache.get(state)
  if (kept && kept.key === filterKey() && runs === CHECK_RUNS) return kept.out
  const films = state.games.filter(finished).sort((x, y) => x.date.localeCompare(y.date))
  const models = new Map<string, SimModel>()
  const calls: SimCall[] = []
  for (const g of films) {
    const before = films.filter((x) => x.date < g.date && sizeAllowed(x))
    if (!before.length) continue
    const read = backtestPick(g)
    if (read === undefined) continue
    const m = models.get(g.date) ?? models.set(g.date, simModel(before)).get(g.date)!
    const sim = simChance(m, g.teamA, g.teamB, liveTargetOf(g), runs, hash(g.id))
    calls.push({ gameId: g.id, date: g.date, sim, read, y: g.winner === "A" ? 1 : 0 })
  }
  const n = calls.length
  const right = (p: number, y: number) => (p === 0.5 ? 0.5 : (p > 0.5) === (y === 1) ? 1 : 0)
  const out: SimCheck = {
    calls,
    games: n,
    simLoss: n ? calls.reduce((s, c) => s + loss(c.sim, c.y), 0) / n : Math.log(2),
    readLoss: n ? calls.reduce((s, c) => s + loss(c.read, c.y), 0) / n : Math.log(2),
    simRight: calls.reduce((s, c) => s + right(c.sim, c.y), 0),
    readRight: calls.reduce((s, c) => s + right(c.read, c.y), 0),
    ready: false,
  }
  out.ready = n >= READY && out.simLoss < out.readLoss
  if (runs === CHECK_RUNS) checkCache.set(state, { key: filterKey(), out })
  return out
}

const modelCache = new WeakMap<PooleanState, { key: string; m: SimModel }>()
/** The model over every finished filmed game the filters allow (even teams by default), kept per copy of the league data and filters. */
export function leagueSimModel(state: PooleanState): SimModel {
  const kept = modelCache.get(state)
  if (kept && kept.key === filterKey()) return kept.m
  const m = simModel(state.games.filter(sizeAllowed))
  modelCache.set(state, { key: filterKey(), m })
  return m
}
