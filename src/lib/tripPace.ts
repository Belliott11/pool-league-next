import { countsForBeatRate } from "@/lib/beatRate"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Quick or patient trips (asked 2026-12-21). Each 2 and 3 gets how long its team had had the ball: the seconds of video since the ball
// last changed hands (a make, a miss the other team got, or a live-ball turnover). Quick is under QUICK seconds, long is LONG or more,
// the rest in between. A shot after its own team's offensive rebound is a second chance (Second-Chance Conversion covers those), so it
// is left out, and so is the first trip of a game and any gap over BREAK seconds (a break in the video, not play). Only games where every
// shot has a video time, under the current filters like the other shooting cards.
// Also, for each player, what the other team scored right after the player gave the ball back (a miss the other team got, or a live-ball
// turnover): the quick points they gave up, per trip they ended that way.

export const QUICK = 6
export const LONG = 15
export const BREAK = 60
export const MIN_SHOTS = 10 // timed shots before a player is listed
export const MIN_SIDE = 4 // shots quick or long before a player's dot is drawn: one quick make read as 3.00
export const THIN = 25 // fewer than this is an early read (italics)
export const LEAN = 5 // each bucket's points a shot leans on the league's by this many shots
export const KINDS = ["quick", "middle", "long"] as const
export type Kind = (typeof KINDS)[number]

export interface Bucket { shots: number; points: number; pps: number }
export interface TripShot { e: ScoringEvent; kind: Kind; secs: number }
export interface GiveBack { ended: number; quick: number; points: number } // trips ended by a miss or turnover, quick answers, their points
export interface PaceRow {
  id: string
  name: string
  shots: number
  buckets: Record<Kind, Bucket>
  leaned: Record<Kind, number>
  longShare: number
  back: GiveBack
  backPer: number // quick points given up per trip ended, leaning on the league's by LEAN trips
  thin: boolean
}
export interface TripPace { rows: PaceRow[]; league: { buckets: Record<Kind, Bucket>; back: GiveBack; shots: number } }

const pts = (e: ScoringEvent) => (e.made !== false ? e.points : 0)
const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
export const kindOf = (secs: number): Kind => (secs < QUICK ? "quick" : secs >= LONG ? "long" : "middle")
export const timed = (g: Game) => g.scoringEvents.length > 0 && g.scoringEvents.every((e) => typeof e.videoTime === "number")

interface GameTrips { shots: TripShot[]; ends: { by: string; quick: number | null }[] }
const kept = new WeakMap<Game, GameTrips>()

// One game's trips in video order. `ends` is every miss the other team got and every live-ball turnover, with the points the other team
// scored on a quick shot right after (0 when their next shot was not quick or missed, null when unknown: a break or the game ending).
export function gameTrips(g: Game): GameTrips {
  const have = kept.get(g)
  if (have) return have
  const team = (id: string) => (g.teamA.includes(id) ? 0 : g.teamB.includes(id) ? 1 : null)
  const onShot = new Set(g.scoringEvents.map((e) => e.turnoverEventId).filter(Boolean))
  type Ev = { t: number; side: 0 | 1; shot?: ScoringEvent; by: string }
  const evs: Ev[] = []
  for (const e of g.scoringEvents) {
    const s = team(e.scorerId)
    if (s !== null && typeof e.videoTime === "number") evs.push({ t: e.videoTime, side: s, shot: e, by: e.scorerId })
  }
  for (const x of g.turnoverEvents) {
    const s = team(x.playerId)
    if (s === null || x.missEventId || onShot.has(x.id) || typeof x.videoTime !== "number") continue
    evs.push({ t: x.videoTime, side: s, by: x.playerId })
  }
  evs.sort((a, b) => a.t - b.t)
  const out: GameTrips = { shots: [], ends: [] }
  let gain: number | null = null // when the team with the ball got it
  let owner: 0 | 1 | null = null
  let second = false // the current trip has had an offensive rebound
  let pending: { i: number; side: 0 | 1; t: number } | null = null // the latest give-back, waiting for the other team's next shot
  let last: number | null = null
  for (const v of evs) {
    if (last !== null && v.t - last > BREAK) { gain = null; owner = null; pending = null }
    last = v.t
    const fresh = owner === v.side && gain !== null && !second
    if (v.shot && v.shot.points === 1) continue // free throws do not change who has the ball here
    if (v.shot && isShot(v.shot)) {
      const secs = gain !== null ? v.t - gain : null
      if (fresh && secs !== null) out.shots.push({ e: v.shot, kind: kindOf(secs), secs })
      if (pending && pending.side !== v.side) {
        out.ends[pending.i].quick = secs !== null && fresh && secs < QUICK ? pts(v.shot) : 0
        pending = null
      }
      const made = v.shot.made !== false
      const keptBall = !made && v.shot.rebounderId && team(v.shot.rebounderId) === v.side
      if (keptBall) { owner = v.side; second = true; continue }
      if (!made) { out.ends.push({ by: v.by, quick: null }); pending = { i: out.ends.length - 1, side: v.side, t: v.t } }
      owner = v.side === 0 ? 1 : 0
      gain = v.t
      second = false
    } else {
      // A live-ball turnover.
      if (pending && pending.side !== v.side) { out.ends[pending.i].quick = 0; pending = null }
      out.ends.push({ by: v.by, quick: null })
      pending = { i: out.ends.length - 1, side: v.side, t: v.t }
      owner = v.side === 0 ? 1 : 0
      gain = v.t
      second = false
    }
  }
  kept.set(g, out)
  return out
}

const bucket = (shots: TripShot[]): Bucket => {
  const p = shots.reduce((n, s) => n + pts(s.e), 0)
  return { shots: shots.length, points: p, pps: shots.length ? p / shots.length : 0 }
}
const buckets = (shots: TripShot[]) => Object.fromEntries(KINDS.map((k) => [k, bucket(shots.filter((s) => s.kind === k))])) as Record<Kind, Bucket>
const giveBack = (ends: GameTrips["ends"]): GiveBack => {
  const known = ends.filter((x) => x.quick !== null)
  return { ended: known.length, quick: known.filter((x) => (x.quick ?? 0) > 0).length, points: known.reduce((n, x) => n + (x.quick ?? 0), 0) }
}

export function tripPace(state: PooleanState): TripPace {
  const leagueGames = state.games.filter((g) => countsForBeatRate(g) && timed(g))
  const all = leagueGames.map(gameTrips)
  const shots = all.flatMap((t) => t.shots)
  const league = { buckets: buckets(shots), back: giveBack(all.flatMap((t) => t.ends)), shots: shots.length }
  const backRate = league.back.ended ? league.back.points / league.back.ended : 0
  const rows = state.players
    .map((p) => {
      const gs = qualifyingGamesForPlayer(state, p.id).filter((g) => countsForBeatRate(g) && timed(g)).map(gameTrips)
      const mine = gs.flatMap((t) => t.shots.filter((s) => s.e.scorerId === p.id))
      const back = giveBack(gs.flatMap((t) => t.ends.filter((x) => x.by === p.id)))
      const b = buckets(mine)
      return {
        id: p.id,
        name: p.name,
        shots: mine.length,
        buckets: b,
        leaned: Object.fromEntries(KINDS.map((k) => [k, (b[k].points + LEAN * league.buckets[k].pps) / (b[k].shots + LEAN)])) as Record<Kind, number>,
        longShare: mine.length ? b.long.shots / mine.length : 0,
        back,
        backPer: (back.points + LEAN * backRate) / (back.ended + LEAN),
        thin: mine.length < THIN,
      }
    })
    .filter((r) => r.shots >= MIN_SHOTS)
    .sort((a, b) => b.leaned.long - a.leaned.long)
  return { rows, league }
}
