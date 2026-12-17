import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// Shooting by the score (asked 2026-12-17): each player's points a shot on 2s and 3s when their team was ahead, tied or behind before the
// shot, and late (either team within LATE of the game's target; games stopped short have no late), against their own points a shot over
// the same games. The gap leans toward none by LEAN shots, and a situation is shown from MIN_SIDE shots. Shots are in the order logged,
// or by video time when every shot has one (as the game replay). Over each player's games under the current filters, like the other
// shooting cards; the league line uses every player's shots in those games.

export const LATE = 4
export const LEAN = 8
export const MIN_SHOTS = 20
export const MIN_SIDE = 6
export const THIN = 12 // a situation under this many shots is an early read (italics)

export type Lead = "ahead" | "tied" | "behind"
export type Situation = Lead | "late"
export const SITUATIONS: Situation[] = ["ahead", "tied", "behind", "late"]
export interface Spot { lead: Lead; late: boolean }
export interface Side { shots: number; points: number; pps: number; lift: number }
export interface SplitRow { id: string; name: string; shots: number; points: number; pps: number; by: Record<Situation, Side | null> }
export interface ScoreSplits { rows: SplitRow[]; league: Record<Situation | "all", { shots: number; pps: number }> }

type G = Pick<Game, "teamA" | "teamB" | "scoringEvents" | "liveTarget" | "stoppedEarly">

const kept = new WeakMap<object, Map<string, Spot>>()
/** The score before each 2 and 3 in a game, from the shooter's side, by event id. */
export function situationsOf(game: G): Map<string, Spot> {
  const was = kept.get(game)
  if (was) return was
  const evs = [...game.scoringEvents]
  if (evs.length && evs.every((e) => typeof e.videoTime === "number")) evs.sort((x, y) => x.videoTime! - y.videoTime!)
  const target = !game.stoppedEarly && Number(game.liveTarget) > 0 ? Number(game.liveTarget) : null
  const out = new Map<string, Spot>()
  let a = 0, b = 0
  for (const e of evs) {
    const side = game.teamA.includes(e.scorerId) ? "A" : game.teamB.includes(e.scorerId) ? "B" : null
    if (side && (e.points === 2 || e.points === 3)) {
      const [mine, theirs] = side === "A" ? [a, b] : [b, a]
      out.set(e.id, { lead: mine > theirs ? "ahead" : mine < theirs ? "behind" : "tied", late: target !== null && Math.max(a, b) >= target - LATE })
    }
    if (e.made !== false && side === "A") a += e.points
    if (e.made !== false && side === "B") b += e.points
  }
  kept.set(game, out)
  return out
}

const tally = () => ({ shots: 0, points: 0 })

export function scoreSplits(state: PooleanState): ScoreSplits {
  const league = Object.fromEntries([...SITUATIONS, "all"].map((k) => [k, tally()])) as Record<Situation | "all", { shots: number; points: number }>
  const seen = new Set<string>()
  const rows: SplitRow[] = []
  for (const p of state.players) {
    const all = tally()
    const by = Object.fromEntries(SITUATIONS.map((k) => [k, tally()])) as Record<Situation, { shots: number; points: number }>
    for (const g of qualifyingGamesForPlayer(state, p.id)) {
      const spots = situationsOf(g)
      for (const e of g.scoringEvents) {
        const s = spots.get(e.id)
        if (!s) continue
        const pts = e.made !== false ? e.points : 0
        const keys: (Situation | "all")[] = s.late ? [s.lead, "late", "all"] : [s.lead, "all"]
        if (e.scorerId === p.id) {
          for (const k of keys) {
            const t = k === "all" ? all : by[k]
            t.shots++
            t.points += pts
          }
        }
        if (!seen.has(e.id)) {
          seen.add(e.id)
          for (const k of keys) { league[k].shots++; league[k].points += pts }
        }
      }
    }
    if (all.shots < MIN_SHOTS) continue
    const pps = all.points / all.shots
    const side = (t: { shots: number; points: number }): Side | null => {
      if (t.shots < MIN_SIDE) return null
      const x = t.points / t.shots
      return { ...t, pps: x, lift: (t.shots / (t.shots + LEAN)) * (x - pps) }
    }
    rows.push({ id: p.id, name: p.name, ...all, pps, by: Object.fromEntries(SITUATIONS.map((k) => [k, side(by[k])])) as Record<Situation, Side | null> })
  }
  rows.sort((x, y) => (y.by.late?.lift ?? -9) - (x.by.late?.lift ?? -9) || x.name.localeCompare(y.name))
  const out = Object.fromEntries(Object.entries(league).map(([k, t]) => [k, { shots: t.shots, pps: t.shots ? t.points / t.shots : 0 }])) as ScoreSplits["league"]
  return { rows, league: out }
}
