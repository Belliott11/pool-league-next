import { nightOrder } from "@/lib/fatigue"
import { isFilmed } from "@/lib/filmed"
import { orderedActions } from "@/lib/tripFlow"
import type { Game, PooleanState } from "@/lib/types"

// The heartbeat of a game (asked 2026-12-30): every shot and live-ball turnover at the moment it happened, a tall beat for a basket and a
// short one for a miss, so a game's bursts and dry spells show. Only games where every shot has a video time. One game's own line, so
// every finished filmed game counts whatever the Filters, except one stopped early.

export const BREAK = 60 // a longer gap between plays is a break in the video, so it counts as this many seconds
export const MIN_PLAYS = 12

export interface Beat { t: number; side: "A" | "B"; kind: "three" | "two" | "miss" | "tov"; by: string; event: string } // t: seconds of play since the first beat
export interface Heartbeat {
  id: string
  date: string
  a: number
  b: number
  beats: Beat[]
  length: number // seconds of play, breaks shortened
  dry: { from: number; to: number; misses: number } | null // the longest stretch between baskets, either team's
  burst: { from: number; to: number; baskets: number } | null // the most baskets inside BURST seconds, 3 or more
}
export const BURST = 60

export function heartbeatOf(g: Game): Heartbeat | null {
  if (!isFilmed(g) || g.stoppedEarly || g.liveInProgress) return null
  if (g.scoringEvents.some((e) => e.points !== 1 && typeof e.videoTime !== "number")) return null
  const steals = new Map(g.stealEvents.map((s) => [s.id, s.videoTime]))
  const plays = orderedActions(g)
    .map((x) => ({ x, at: x.shot ? x.shot.videoTime : (x.tov!.videoTime ?? (x.tov!.stealEventId ? steals.get(x.tov!.stealEventId) : undefined)) }))
    .filter((p): p is { x: (typeof p)["x"]; at: number } => typeof p.at === "number")
    .sort((p, q) => p.at - q.at)
  if (plays.length < MIN_PLAYS) return null
  let t = 0
  const beats = plays.map(({ x, at }, i): Beat => {
    if (i) t += Math.min(BREAK, at - plays[i - 1].at)
    const made = x.shot && x.shot.made !== false
    return { t, side: x.side ? "B" : "A", kind: !x.shot ? "tov" : !made ? "miss" : x.shot.points === 3 ? "three" : "two", by: x.by, event: x.shot?.id ?? x.tov!.id }
  })
  const scored = beats.filter((k) => k.kind === "two" || k.kind === "three")
  let dry: Heartbeat["dry"] = null
  let burst: Heartbeat["burst"] = null
  scored.forEach((k, i) => {
    const prev = scored[i - 1]
    const from = prev ? prev.t : 0
    if (!dry || k.t - from > dry.to - dry.from) dry = { from, to: k.t, misses: beats.filter((m) => m.kind === "miss" && m.t >= from && m.t < k.t).length }
    let j = i
    while (scored[j + 1] && scored[j + 1].t - k.t <= BURST) j++
    if (j - i + 1 >= 3 && (!burst || j - i + 1 > burst.baskets)) burst = { from: k.t, to: scored[j].t, baskets: j - i + 1 }
  })
  const points = (team: string[]) => g.scoringEvents.reduce((s, e) => s + (e.made !== false && team.includes(e.scorerId) ? e.points : 0), 0)
  return { id: g.id, date: g.date || "", a: points(g.teamA), b: points(g.teamB), beats, length: t, dry, burst }
}

/** Every game with one, newest night first, a night's games in the order they were played. */
export function heartbeats(state: PooleanState): Heartbeat[] {
  const dates = [...new Set(state.games.map((g) => g.date))].sort().reverse()
  return dates.flatMap((d) => nightOrder(state, d)).map(heartbeatOf).filter((x): x is Heartbeat => !!x)
}

/** 95 seconds as "1:35". */
export const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`
