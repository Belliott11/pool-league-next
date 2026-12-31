import { signed } from "./format"

// The scale two dots a row share (Dumbbell.tsx on both sites, 2026-12-31): points a shot from zero, a rate as a percentage from zero, or a
// rating that runs either side of zero.
export type DumbbellKind = "points" | "pct" | "signed"

export interface DumbbellScale {
  ticks: number[]
  at: (v: number) => number // percent of the way across, with room for a dot at each end
  tick: (v: number) => string
  value: (v: number) => string
  change: (d: number) => string
}

export function dumbbellScale(kind: DumbbellKind, values: (number | null)[]): DumbbellScale {
  const has = values.filter((v): v is number => v !== null)
  let lo = 0, hi: number, step: number
  if (kind === "points") {
    step = 0.5
    hi = Math.ceil(Math.max(1, ...has) * 4) / 4
  } else if (kind === "pct") {
    hi = Math.min(1, Math.ceil(Math.max(0.4, ...has) * 10 - 1e-9) / 10)
    step = 0.2
  } else {
    // Zero is always on the scale.
    lo = Math.min(-0.5, Math.floor(Math.min(0, ...has) * 2) / 2)
    hi = Math.max(0.5, Math.ceil(Math.max(0, ...has) * 2) / 2)
    step = hi - lo > 6 ? 2 : hi - lo > 2.5 ? 1 : 0.5
  }
  const ticks: number[] = []
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + 1e-9; i++) ticks.push(i * step + 0)
  const pct = (v: number) => `${Math.round(v * 100)}%`
  return {
    ticks,
    at: (v) => 3 + ((v - lo) / (hi - lo)) * 94,
    tick: kind === "pct" ? pct : kind === "signed" ? (v) => signed(v, step < 1 ? 1 : 0) : (v) => v.toFixed(1),
    value: kind === "pct" ? pct : kind === "signed" ? (v) => signed(v, 1) : (v) => v.toFixed(2),
    change: kind === "pct" ? (d) => signed(d * 100, 0) : kind === "signed" ? (d) => signed(d, 1) : (d) => signed(d, 2),
  }
}
