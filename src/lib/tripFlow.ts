import { countsForBeatRate } from "@/lib/beatRate"
import { shotEnd, type MissEnd } from "@/lib/epa"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent, TurnoverEvent } from "@/lib/types"

// Where a trip goes (asked 2026-12-21): every trip from its first ending, a 2 or a 3 or a live-ball turnover, to what that shot did
// (made, out of bounds, the defense's ball, or kept by an offensive rebound), and for a kept miss whether the trip still scored. A flow
// chart of what five cards each count a part of. Filmed games under the Filters like the other shooting cards. A player's version is the
// trips they ended first (their shot or their turnover); what a kept miss led to counts whoever shot next.
// Order: video time when every shot and turnover has one, else the shot log's order with turnovers as trips of their own (a turnover
// after an offensive rebound then reads as a new trip, rare).

export type Start = "two" | "three" | "tov"
export type End = Exclude<MissEnd, "made"> | "made"
export interface Flow {
  trips: number
  starts: Record<Start, number>
  ends: Record<"two" | "three", Record<End, number>>
  after: { scored: number; lost: number; points: number }
  points: number // every point scored from 2s and 3s on these trips, second chances included
}

export type Action = { side: 0 | 1; by: string; shot?: ScoringEvent; tov?: TurnoverEvent }

const kept = new WeakMap<Game, Action[]>()
// A game's 2s, 3s and live-ball turnovers in order (free throws left out: they do not change who has the ball here).
export function orderedActions(g: Game): Action[] {
  const have = kept.get(g)
  if (have) return have
  const team = (id: string): 0 | 1 | null => (g.teamA.includes(id) ? 0 : g.teamB.includes(id) ? 1 : null)
  const onShot = new Set(g.scoringEvents.map((e) => e.turnoverEventId).filter(Boolean))
  const shots = g.scoringEvents.filter((e) => (e.points === 2 || e.points === 3) && team(e.scorerId) !== null)
  const tovs = g.turnoverEvents.filter((t) => !t.missEventId && !onShot.has(t.id) && team(t.playerId) !== null)
  const timed = shots.every((e) => typeof e.videoTime === "number") && tovs.every((t) => typeof t.videoTime === "number")
  const acts: (Action & { t: number; i: number })[] = [
    ...shots.map((e, i) => ({ side: team(e.scorerId)!, by: e.scorerId, shot: e, t: timed ? e.videoTime! : i, i })),
    ...tovs.map((x, i) => ({ side: team(x.playerId)!, by: x.playerId, tov: x, t: timed ? x.videoTime! : Infinity, i: shots.length + i })),
  ]
  acts.sort((a, b) => a.t - b.t || a.i - b.i)
  const out = acts.map(({ side, by, shot, tov }) => ({ side, by, shot, tov }))
  kept.set(g, out)
  return out
}

const blank = (): Flow => ({
  trips: 0,
  starts: { two: 0, three: 0, tov: 0 },
  ends: { two: { made: 0, out: 0, lost: 0, kept: 0 }, three: { made: 0, out: 0, lost: 0, kept: 0 } },
  after: { scored: 0, lost: 0, points: 0 },
  points: 0,
})

function addGame(f: Flow, g: Game, who?: string) {
  const outs = new Set(g.turnoverEvents.map((t) => t.missEventId).filter(Boolean) as string[])
  let chain: { side: 0 | 1; mine: boolean } | null = null // a trip kept alive by an offensive rebound
  for (const a of orderedActions(g)) {
    if (chain && chain.side === a.side) {
      const end = a.shot ? shotEnd(g, a.shot, outs) : "lost"
      if (end === "kept") continue
      if (chain.mine) {
        if (end === "made") {
          f.after.scored++
          f.after.points += a.shot!.points
          f.points += a.shot!.points
        } else f.after.lost++
      }
      chain = null
      continue
    }
    if (chain?.mine) f.after.lost++
    chain = null
    const mine = !who || a.by === who
    const end = a.shot ? shotEnd(g, a.shot, outs) : null
    if (mine) {
      f.trips++
      if (!a.shot) f.starts.tov++
      else {
        const k = a.shot.points === 3 ? "three" : "two"
        f.starts[k]++
        f.ends[k][end!]++
        if (end === "made") f.points += a.shot.points
      }
    }
    if (end === "kept") chain = { side: a.side, mine }
  }
  if (chain?.mine) f.after.lost++
}

const cache = new WeakMap<PooleanState, Map<string, Flow>>()
export function tripFlow(state: PooleanState, pid?: string): Flow {
  const byKey = cache.get(state) ?? cache.set(state, new Map()).get(state)!
  const key = pid ?? ""
  const hit = byKey.get(key)
  if (hit) return hit
  const games = (pid ? qualifyingGamesForPlayer(state, pid) : state.games).filter((g) => countsForBeatRate(g) && g.scoringEvents.length > 0)
  const f = blank()
  for (const g of games) addGame(f, g, pid)
  byKey.set(key, f)
  return f
}

// Shares of trips, for the sentence under the chart: made on the first try, a miss out of bounds, a turnover.
export function flowShares(f: Flow) {
  const n = f.trips || 1
  const made = f.ends.two.made + f.ends.three.made
  const out = f.ends.two.out + f.ends.three.out
  return { made: made / n, out: out / n, tov: f.starts.tov / n, kept: (f.ends.two.kept + f.ends.three.kept) / n, perTrip: f.points / n }
}

// The flow chart's nodes and bands: columns 0 trips, 1 how it first ended, 2 what the shot did, 3 what a kept miss led to.
export type Tone = "pos" | "neg" | "mid" | "base"
export interface FlowNode { key: string; col: number; label: string; value: number; tone: Tone }
export interface FlowLink { from: string; to: string; value: number; tone: Tone }

export function flowGraph(f: Flow): { nodes: FlowNode[]; links: FlowLink[] } {
  const e = f.ends
  const sum = (k: "made" | "out" | "lost" | "kept") => e.two[k] + e.three[k]
  const nodes: FlowNode[] = [
    { key: "trips", col: 0, label: "Trips", value: f.trips, tone: "base" },
    { key: "two", col: 1, label: "2s", value: f.starts.two, tone: "base" },
    { key: "three", col: 1, label: "3s", value: f.starts.three, tone: "base" },
    { key: "tov", col: 1, label: "Turnovers", value: f.starts.tov, tone: "neg" },
    { key: "made", col: 2, label: "Made", value: sum("made"), tone: "pos" },
    { key: "kept", col: 2, label: "Kept it", value: sum("kept"), tone: "mid" },
    { key: "lost", col: 2, label: "Defense's ball", value: sum("lost"), tone: "neg" },
    { key: "out", col: 2, label: "Out of bounds", value: sum("out"), tone: "neg" },
    { key: "scored", col: 3, label: "Scored", value: f.after.scored, tone: "pos" },
    { key: "lostAfter", col: 3, label: "Lost it", value: f.after.lost, tone: "neg" },
  ]
  const tone: Record<string, Tone> = { made: "pos", kept: "mid", lost: "neg", out: "neg" }
  const links: FlowLink[] = [
    { from: "trips", to: "two", value: f.starts.two, tone: "base" },
    { from: "trips", to: "three", value: f.starts.three, tone: "base" },
    { from: "trips", to: "tov", value: f.starts.tov, tone: "neg" },
    ...(["two", "three"] as const).flatMap((s) => (["made", "kept", "lost", "out"] as const).map((k) => ({ from: s, to: k, value: e[s][k], tone: tone[k] }))),
    { from: "kept", to: "scored", value: f.after.scored, tone: "pos" },
    { from: "kept", to: "lostAfter", value: f.after.lost, tone: "neg" },
  ]
  return { nodes: nodes.filter((n) => n.value > 0), links: links.filter((l) => l.value > 0) }
}

