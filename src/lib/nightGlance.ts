import { timelineOf } from "@/lib/oddsTimeline"
import type { Game, PooleanState } from "@/lib/types"

// Every game of a night at a glance (asked 2026-12-21): Team A's chance after every basket from the Odds tab's own timeline, the final,
// the winner's lowest chance when it was a comeback (30% or under) and the lead changes. Drawn small, side by side, on the night recap.

export interface Glance { game: Game; points: [number, number][]; a: number; b: number; comeback: number | null; changes: number }

export function glanceOf(state: PooleanState, g: Game): Glance | null {
  const t = timelineOf(state, g)
  if (t.steps.length < 4) return null
  const last = t.steps.at(-1)!
  const n = t.steps.length
  const points: [number, number][] = [[0, t.start], ...t.steps.map((s, i) => [(i + 1) / n, s.after] as [number, number])]
  const aWon = last.a > last.b
  const low = Math.min(...points.map(([, p]) => (aWon ? p : 1 - p)))
  let changes = 0
  let lead = 0
  for (const s of t.steps) {
    const now = Math.sign(s.a - s.b)
    if (now !== 0 && lead !== 0 && now !== lead) changes++
    if (now !== 0) lead = now
  }
  return { game: g, points, a: last.a, b: last.b, comeback: low <= 0.3 ? low : null, changes }
}

