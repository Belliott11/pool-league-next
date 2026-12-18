import { filters } from "@/lib/filters"
import { filmedGames } from "@/lib/filmed"
import { DEFAULT_TARGET, PREGAME_WEIGHT_LIVE } from "@/lib/live"
import { ballRates, gapFor, winProbabilityWithBall, type BallRates } from "@/lib/liveBall"
import { backtestPick, predictRealMatchup, readInterval } from "@/lib/matchup"
import { leagueSimModel, simChance, simCheck } from "@/lib/playerSim"
import { pairFit } from "@/lib/teammates"
import { usualTarget, winChanceWith } from "@/lib/winsAdded"
import { gameOver } from "@/lib/race"
import type { PooleanState } from "@/lib/types"

// Dream matchup (page #/games/dream/<a,b,c>.<d,e>; player ids have hyphens, never dots): any two teams from the roster. The chance is the live odds at the tip (liveBall.ts):
// the pre-game read (predictRealMatchup, the old site's results) at the live weight, raced by trips with the ball at the league's trip
// rates, first to the usual target, win by 2. Then one game played out trip by trip with a seeded random draw: each trip scores at the
// team's rate (set so the chance at the tip matches), a 2 or a 3 at the league's mix, the scorer drawn by each player's own makes of that
// kind a game, and a pass by the league's share of assisted baskets and each teammate's assists a game. Players' rates lean on the league
// average by LEAN games, so a newcomer is an average player rather than a blank.

export const LEAN = 3
export const FIT_READY = 20 // filmed games the teammate-fit check must have called before it can change the chance

export interface Profile {
  id: string
  games: number
  twos: number // made 2s a game, leaned
  threes: number
  assists: number
  misses: number // missed 2s and 3s a game, leaned
  missed3: number // of those, the share that are 3s
  turnovers: number // live-ball turnovers a game, leaned
  boards: number // offensive rebounds a game, leaned
}

export interface Line {
  id: string
  points: number
  threes: number
  assists: number
  shots: number
  made: number
  outOfBounds: number // their misses that went out of bounds
  offRebounds: number
  turnovers: number
}

// How a trip that does not score ends, and how often a miss stays alive, from the filmed games.
export interface Endings {
  keep: number // a miss the shooting team rebounds
  oob2: number // a missed 2 that goes out of bounds
  oob3: number
  turnover: number // of the trips that end without a basket, the share that end in a live-ball turnover
}

export interface DreamPlay {
  side: "A" | "B"
  scorer: string
  passer: string | null
  points: 2 | 3
  a: number
  b: number
  lead: boolean // took the lead
}

export interface DreamGame {
  a: number
  b: number
  lines: Line[]
  plays: DreamPlay[]
  leadChanges: number
  tripsA: number
  tripsB: number
}

export interface Dream {
  target: number
  read: number | null // the pre-game read's own number for Team A, before the live weight
  chance: number // Team A's chance at the tip
  range: [number, number] // the middle 80% of the chance, from how sure the read can be (readInterval)
  fitUsed: boolean // teammate fit moved the chance (only once fitCheck says it calls games better)
  fitLean: number // what teammate fit would move Team A's chance by, in points, used or not
  sim: number // Team A's chance from the player sim (playerSim.ts), used or not
  simUsed: boolean // the player sim gives the chance (only once simCheck says it calls games better than the read)
  factors: { label: string; lean: number }[]
  game: DreamGame
}

// Each player's makes and assists a game over the filmed games, leaned on the league average.
export function profiles(state: PooleanState): Map<string, Profile> {
  const games = filmedGames(state)
  const zero = () => ({ g: 0, t2: 0, t3: 0, ast: 0, m2: 0, m3: 0, to: 0, orb: 0 })
  const per = new Map<string, ReturnType<typeof zero>>()
  for (const g of games) {
    for (const id of [...g.teamA, ...g.teamB]) {
      const v = per.get(id) ?? per.set(id, zero()).get(id)!
      v.g++
    }
    const sideOf = (id: string) => (g.teamA.includes(id) ? "A" : g.teamB.includes(id) ? "B" : null)
    const onShot = new Set(g.scoringEvents.map((e) => e.turnoverEventId).filter(Boolean))
    for (const e of g.scoringEvents) {
      if (e.points === 1) continue
      const s = per.get(e.scorerId)
      if (e.made === false) {
        if (s) e.points === 3 ? s.m3++ : s.m2++
        const r = e.rebounderId ? per.get(e.rebounderId) : undefined
        if (r && !e.turnoverEventId && sideOf(e.rebounderId!) === sideOf(e.scorerId)) r.orb++
        continue
      }
      if (s) e.points === 3 ? s.t3++ : s.t2++
      const a = e.assistId && e.assistId !== e.scorerId ? per.get(e.assistId) : undefined
      if (a) a.ast++
    }
    for (const t of g.turnoverEvents) if (!t.missEventId && !onShot.has(t.id)) {
      const v = per.get(t.playerId)
      if (v) v.to++
    }
  }
  const tot = zero()
  for (const v of per.values()) for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += v[k]
  const G = tot.g || 1
  const avg = { t2: tot.g ? tot.t2 / G : 2, t3: tot.g ? tot.t3 / G : 0.4, ast: tot.g ? tot.ast / G : 1, miss: tot.g ? (tot.m2 + tot.m3) / G : 3, to: tot.g ? tot.to / G : 0.5, orb: tot.g ? tot.orb / G : 0.5 }
  const share3 = tot.m2 + tot.m3 ? tot.m3 / (tot.m2 + tot.m3) : 0.25
  const out = new Map<string, Profile>()
  for (const p of state.players) {
    const v = per.get(p.id) ?? zero()
    const lean = (x: number, m: number) => (x + LEAN * m) / (v.g + LEAN)
    const misses = v.m2 + v.m3
    out.set(p.id, {
      id: p.id,
      games: v.g,
      twos: lean(v.t2, avg.t2),
      threes: lean(v.t3, avg.t3),
      assists: lean(v.ast, avg.ast),
      misses: lean(misses, avg.miss),
      missed3: (v.m3 + 5 * share3) / (misses + 5), // their own mix of misses, leaned on the league's by 5 misses
      turnovers: lean(v.to, avg.to),
      boards: lean(v.orb, avg.orb),
    })
  }
  return out
}

// The league's ways a trip goes on or ends without a basket.
export function endings(state: PooleanState): Endings {
  let miss2 = 0, miss3 = 0, out2 = 0, out3 = 0, kept = 0, lost = 0, to = 0
  for (const g of filmedGames(state)) {
    const sideOf = (id: string) => (g.teamA.includes(id) ? "A" : g.teamB.includes(id) ? "B" : null)
    const outs = new Set(g.turnoverEvents.map((t) => t.missEventId).filter(Boolean))
    const onShot = new Set(g.scoringEvents.map((e) => e.turnoverEventId).filter(Boolean))
    for (const e of g.scoringEvents) {
      if (e.made !== false || (e.points !== 2 && e.points !== 3)) continue
      if (e.points === 3) miss3++
      else miss2++
      if (outs.has(e.id)) e.points === 3 ? out3++ : out2++
      if (e.rebounderId && !e.turnoverEventId && sideOf(e.rebounderId) === sideOf(e.scorerId)) kept++
      else lost++
    }
    for (const t of g.turnoverEvents) if (!t.missEventId && !onShot.has(t.id)) to++
  }
  const misses = miss2 + miss3
  return {
    keep: misses ? kept / misses : 0.2,
    oob2: miss2 ? out2 / miss2 : 0.2,
    oob3: miss3 ? out3 / miss3 : 0.4,
    turnover: lost + to ? to / (lost + to) : 0.2,
  }
}

// The league's share of made baskets that came off a pass.
export function assistedShare(state: PooleanState): number {
  let made = 0, ast = 0
  for (const g of filmedGames(state))
    for (const e of g.scoringEvents)
      if (e.made !== false && e.points !== 1) {
        made++
        if (e.assistId && e.assistId !== e.scorerId) ast++
      }
  return made ? ast / made : 0.4
}

// A small seeded random number source (mulberry32), so a matchup's game is the same on every phone until "Play it again".
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const hash = (s: string) => {
  let h = 0x811c9dc5
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return h
}

function pick<T>(items: T[], weight: (x: T) => number, r: number): T {
  const total = items.reduce((s, x) => s + Math.max(0.01, weight(x)), 0)
  let at = r * total
  for (const x of items) {
    at -= Math.max(0.01, weight(x))
    if (at <= 0) return x
  }
  return items[items.length - 1]
}

// A miss by someone on the team, drawn by their misses a game; out of bounds at the league's rate for its kind.
function miss(team: string[], prof: Map<string, Profile>, ends: Endings, lines: Map<string, Line>, rand: () => number): void {
  const who = pick(team, (id) => prof.get(id)?.misses ?? 1, rand())
  const three = rand() < (prof.get(who)?.missed3 ?? 0.25)
  const l = lines.get(who)!
  l.shots++
  if (rand() < (three ? ends.oob3 : ends.oob2)) l.outOfBounds++
}

export function playGame(teamA: string[], teamB: string[], pA: number, pB: number, rates: BallRates, prof: Map<string, Profile>, assisted: number, target: number, seed: number, ends: Endings = { keep: 0, oob2: 0, oob3: 0, turnover: 0 }): DreamGame {
  const rand = rng(seed)
  const blank = (id: string): Line => ({ id, points: 0, threes: 0, assists: 0, shots: 0, made: 0, outOfBounds: 0, offRebounds: 0, turnovers: 0 })
  const lines = new Map<string, Line>([...teamA, ...teamB].map((id) => [id, blank(id)]))
  const plays: DreamPlay[] = []
  let a = 0, b = 0, leadChanges = 0, tripsA = 0, tripsB = 0
  let leader: "A" | "B" | null = null
  let ball: "A" | "B" = rand() < 0.5 ? "A" : "B"
  for (let trip = 0; trip < 2000 && !gameOver(a, b, target); trip++) {
    const team = ball === "A" ? teamA : teamB
    if (ball === "A") tripsA++
    else tripsB++
    const scores = rand() < (ball === "A" ? pA : pB) // the trip's outcome first, so the box score never changes who wins
    // Misses the team kept alive before the trip ended, each with its offensive rebound (an out-of-bounds miss is never kept).
    while (ends.keep > 0 && rand() < ends.keep) {
      const who = pick(team, (id) => prof.get(id)?.misses ?? 1, rand())
      lines.get(who)!.shots++
      lines.get(pick(team, (id) => prof.get(id)?.boards ?? 1, rand()))!.offRebounds++
    }
    if (!scores) {
      if (rand() < ends.turnover) lines.get(pick(team, (id) => prof.get(id)?.turnovers ?? 1, rand()))!.turnovers++
      else miss(team, prof, ends, lines, rand)
    }
    if (scores) {
      const points: 2 | 3 = rand() < rates.share3 ? 3 : 2
      const scorer = pick(team, (id) => (points === 3 ? prof.get(id)?.threes : prof.get(id)?.twos) ?? 1, rand())
      const mates = team.filter((id) => id !== scorer)
      const passer = mates.length && rand() < assisted ? pick(mates, (id) => prof.get(id)?.assists ?? 1, rand()) : null
      if (ball === "A") a += points
      else b += points
      const l = lines.get(scorer)!
      l.points += points
      l.shots++
      l.made++
      if (points === 3) l.threes++
      if (passer) lines.get(passer)!.assists++
      const now: "A" | "B" | null = a > b ? "A" : b > a ? "B" : leader
      const took = now !== leader && now !== null
      if (took && leader !== null) leadChanges++
      leader = now
      plays.push({ side: ball, scorer, passer, points, a, b, lead: took })
    }
    ball = ball === "A" ? "B" : "A"
  }
  return { a, b, lines: [...lines.values()], plays, leadChanges, tripsA, tripsB }
}

// The player sim's chance is the same for a matchup however many times it is played again, so it is kept per copy of the league data and
// filters (the sim's ratings follow the team-size filter).
const simKept = new WeakMap<PooleanState, Map<string, number>>()
function simFor(state: PooleanState, teamA: string[], teamB: string[], target: number): number {
  const kept = simKept.get(state) ?? simKept.set(state, new Map()).get(state)!
  const k = `${dreamKey(teamA, teamB)}|${target}`
  const fk = `${k}|${JSON.stringify(filters())}`
  if (!kept.has(fk)) kept.set(fk, simChance(leagueSimModel(state), teamA, teamB, target, undefined, hash(k)))
  return kept.get(fk)!
}

export function dreamMatchup(state: PooleanState, teamA: string[], teamB: string[], again = 0): Dream {
  const target = DEFAULT_TARGET
  const rates = ballRates(state)
  const pred = predictRealMatchup(teamA, teamB)
  const fitUsed = fitCheck(state).used
  const shiftOf = teamFitShift(state, teamA, teamB, usualTarget(state))
  const shift = fitUsed ? shiftOf : 0
  const read = pred ? withShift(pred.pA, shift) : null
  const at = (p: number | null) => winProbabilityWithBall(0, 0, target, p, null, rates)
  const sim = simFor(state, teamA, teamB, target)
  const simUsed = simCheck(state).ready
  const chance = simUsed ? sim : at(read)
  const band = simUsed ? null : readInterval(teamA, teamB)
  const range: [number, number] = band ? [at(withShift(band.lo, shift)), at(withShift(band.hi, shift))] : [chance, chance]
  const fitLean = pred ? (at(withShift(pred.pA, shiftOf)) - at(pred.pA)) * 100 : 0
  // The same trip rates the chance uses, so the simulated games win about as often as it says.
  const pre = Math.min(0.97, Math.max(0.03, 0.5 + PREGAME_WEIGHT_LIVE * ((read ?? 0.5) - 0.5)))
  const gap = gapFor(target, simUsed ? Math.min(0.97, Math.max(0.03, sim)) : pre, rates)
  const game = playGame(teamA, teamB, rates.p + gap, rates.p - gap, rates, profiles(state), assistedShare(state), target, hash(`${dreamKey(teamA, teamB)}|${again}`), endings(state))
  return { target, read, chance, range, fitUsed, fitLean, sim, simUsed, factors: pred?.factors ?? [], game }
}

// Teammate fit (teammates.ts pairFit: what each of a pair does for the other in Points added a game) for a whole team is every pair's
// fit counted for both players. The gap between the teams, as a win chance through winChanceWith, moves the read on the log-odds scale.
const logit = (p: number) => Math.log(p / (1 - p))
const withShift = (p: number, shift: number) => (shift ? 1 / (1 + Math.exp(-(logit(Math.min(0.999, Math.max(0.001, p))) + shift))) : p)
function teamFit(state: PooleanState, team: string[]): number {
  let sum = 0
  for (let i = 0; i < team.length; i++) for (let j = i + 1; j < team.length; j++) sum += 2 * pairFit(state, team[i], team[j])
  return sum
}
function teamFitShift(state: PooleanState, teamA: string[], teamB: string[], target: number): number {
  const d = teamFit(state, teamA) - teamFit(state, teamB)
  return d ? logit(winChanceWith(d, target)) : 0
}

// Does teammate fit call games better? Every filmed game with a pre-game read (from earlier games only) is called again with the fit
// from earlier nights only added, and both are scored by log loss over the games where the fit moved the call. It changes the dream
// matchup's chance only once that holds over FIT_READY games.
export interface FitCheck {
  games: number
  plain: number
  withFit: number
  used: boolean
}
const checkCache = new WeakMap<PooleanState, FitCheck>()
export function fitCheck(state: PooleanState): FitCheck {
  const kept = checkCache.get(state)
  if (kept) return kept
  const target = usualTarget(state)
  const loss = (p: number, y: number) => -Math.log(Math.min(0.99, Math.max(0.01, y ? p : 1 - p)))
  const byDate = new Map<string, PooleanState>()
  let games = 0, plain = 0, withFit = 0
  for (const g of filmedGames(state)) {
    if (g.liveInProgress || g.test || (g.winner !== "A" && g.winner !== "B")) continue
    const read = backtestPick(g)
    if (read === undefined) continue
    let before = byDate.get(g.date)
    if (!before) byDate.set(g.date, (before = { ...state, games: state.games.filter((x) => (x.date || "") < g.date) }))
    const shift = teamFitShift(before, g.teamA, g.teamB, target)
    if (!shift) continue
    const y = g.winner === "A" ? 1 : 0
    games++
    plain += loss(read, y)
    withFit += loss(withShift(read, shift), y)
  }
  const out = games ? { games, plain: plain / games, withFit: withFit / games, used: games >= FIT_READY && withFit < plain } : { games: 0, plain: Math.log(2), withFit: Math.log(2), used: false }
  checkCache.set(state, out)
  return out
}

// The address part for a matchup, and back.
export const dreamKey = (a: string[], b: string[]) => `${a.join(",")}.${b.join(",")}`
export function parseDreamKey(key: string, ids: Set<string>): [string[], string[]] {
  const [x = "", y = ""] = key.split(".")
  const side = (s: string) => [...new Set(s.split(",").filter((id) => ids.has(id)))]
  const a = side(x)
  return [a, side(y).filter((id) => !a.includes(id))]
}
