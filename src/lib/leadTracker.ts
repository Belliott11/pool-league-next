import { isFilmed } from "@/lib/filmed"
import type { Game, PooleanState } from "@/lib/types"

// Lead tracker (asked 2026-12-21): the score margin after every basket of every filmed game, from the tip to the final, with the biggest
// lead each way and how often the lead changed hands. The margin, not the win chance (Every game at a glance shows that). One game's own
// line, so every finished filmed game shows whatever the Filters, except one stopped early.

export const MIN_BASKETS = 4

export interface Lead {
  id: string
  date: string
  margins: number[] // Team A's score less Team B's, 0 at the tip, then after every basket
  a: number
  b: number
  bestA: number // Team A's biggest lead
  bestB: number
  changes: number // times the lead passed from one team to the other
  hole: number // the most the winners were down
}

export function leadOf(g: Game): Lead | null {
  if (g.stoppedEarly || g.liveInProgress) return null
  const evs = [...g.scoringEvents]
  if (evs.every((e) => typeof e.videoTime === "number")) evs.sort((x, y) => x.videoTime! - y.videoTime!)
  const margins = [0]
  let a = 0
  let b = 0
  let changes = 0
  let lead = 0
  for (const e of evs) {
    if (e.made === false) continue
    if (g.teamA.includes(e.scorerId)) a += e.points
    else if (g.teamB.includes(e.scorerId)) b += e.points
    else continue
    margins.push(a - b)
    const now = Math.sign(a - b)
    if (now && lead && now !== lead) changes++
    if (now) lead = now
  }
  if (margins.length <= MIN_BASKETS) return null
  const bestA = Math.max(...margins)
  const bestB = -Math.min(...margins) || 0
  return { id: g.id, date: g.date || "", margins, a, b, bestA, bestB, changes, hole: a > b ? bestB : bestA }
}

// Newest night first; within a night, the order the games are kept in.
export function leadTracker(state: PooleanState): Lead[] {
  return state.games.filter(isFilmed).map(leadOf).filter((x): x is Lead => !!x).sort((x, y) => y.date.localeCompare(x.date))
}
