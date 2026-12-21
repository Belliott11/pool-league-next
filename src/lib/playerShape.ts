import { SAY, SAY_LOW, TRAITS, traitVectors, type Trait } from "@/lib/nbaComps"
import { metricsFor, type BoardRow } from "@/lib/scouting"
import type { PooleanState } from "@/lib/types"

// Player shape (asked 2026-12-21): the eight "Plays like" traits as a radar, each against this league (nbaComps.ts's `traitVectors`:
// spreads clipped at 2 and halved, so -1..1 with the league at 0), from the classic layer's leaderboard rows like League twins, so the page
// syncs the classic layer first.

export const SHORT: Record<Trait, string> = {
  scoring: "Scoring", passing: "Passing", rebounding: "Boards", defense: "Defense", range: "Range", rim: "At the rim", efficiency: "Efficiency", creation: "Own shot",
}
export type Shape = Record<Trait, number>

export function playerShapes(state: PooleanState, rows: BoardRow[]): Map<string, Shape> {
  return traitVectors(metricsFor(state, rows))
}

// The two strongest and the weakest trait in words, for the line under the chart.
export function shapeWords(s: Shape): { best: string[]; worst: string | null } {
  const order = [...TRAITS].sort((a, b) => s[b] - s[a])
  const best = order.filter((t) => s[t] > 0.15).slice(0, 2).map((t) => SAY[t])
  const low = order.at(-1)!
  return { best, worst: s[low] < -0.15 ? SAY_LOW[low] : null }
}
