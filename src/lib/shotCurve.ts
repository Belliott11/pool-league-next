import { countsForBeatRate } from "@/lib/beatRate"
import { THREE_LINE } from "@/lib/court"
import type { PooleanState } from "@/lib/types"

// What a shot is worth by distance (asked 2026-12-31, in place of the classic TS% by Shot Distance): the league's points a shot in steps of
// STEP out from the net, with the range each step is likely in. The shot map is twice as long as it is wide, so sideways counts half. A 2
// and a 3 never share a step: the line sits on the edge of one.

export const STEP = 12
const LINE_BIN = THREE_LINE / STEP
export const MIN_BIN = 5 // shots before a step is shown
export const THIN = 15 // fewer is a hollow dot
export const MIN_ALL = 40 // shots before there is a curve
export const RANGE_Z = 1.28 // the middle 80%

export interface CurveBin { from: number; to: number | null; points: 2 | 3; shots: number; made: number; pps: number; lo: number; hi: number; plays: { game: string; event: string }[] } // to null: and beyond
export interface ShotCurve { bins: CurveBin[]; average: number; shots: number }

export const rimDistance = (s: { x: number; y: number }) => Math.hypot((s.x - 50) / 2, s.y)
const LAST = 8 // 96 and beyond is one step
// Where a step is, after "Shots": right at the rim, then out to the line, then back from it.
const WHERE = ["right at the rim", "close in", "a few steps out", "from mid-range", "just inside the line", "just past the line", "a step behind the line", "well behind the line", "from the deepest spots"]
export const whereOf = (b: { from: number }) => WHERE[b.from / STEP]
// The most and least a shot is worth, among steps with enough shots behind them.
export function curveEnds(c: ShotCurve): { best: CurveBin; least: CurveBin } | null {
  const sure = c.bins.filter((b) => b.shots >= THIN).sort((x, y) => y.pps - x.pps)
  return sure.length > 1 ? { best: sure[0], least: sure[sure.length - 1] } : null
}

export function shotCurve(state: PooleanState): ShotCurve | null {
  const by = new Map<number, Omit<CurveBin, "pps" | "lo" | "hi">>()
  let shots = 0
  let points = 0
  for (const g of state.games.filter(countsForBeatRate))
    for (const e of g.scoringEvents) {
      if ((e.points !== 2 && e.points !== 3) || !e.shotLocation) continue
      const step = Math.floor(rimDistance(e.shotLocation) / STEP)
      const i = e.points === 2 ? Math.min(step, LINE_BIN - 1) : Math.min(LAST, Math.max(step, LINE_BIN))
      const b = by.get(i) ?? by.set(i, { from: i * STEP, to: i === LAST ? null : (i + 1) * STEP, points: e.points, shots: 0, made: 0, plays: [] }).get(i)!
      b.shots++
      shots++
      if (e.made !== false) { b.made++; points += e.points }
      b.plays.push({ game: g.id, event: e.id })
    }
  if (shots < MIN_ALL) return null
  const bins = [...by.values()].filter((b) => b.shots >= MIN_BIN).sort((x, y) => x.from - y.from).map((b): CurveBin => {
    const p = b.made / b.shots
    const q = (b.made + 1) / (b.shots + 2) // so a step nobody has missed from still has a range
    const wide = RANGE_Z * b.points * Math.sqrt((q * (1 - q)) / b.shots)
    return { ...b, pps: p * b.points, lo: Math.max(0, p * b.points - wide), hi: Math.min(b.points, p * b.points + wide) }
  })
  return bins.length < 3 ? null : { bins, average: points / shots, shots }
}
