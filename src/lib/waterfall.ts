import type { Parts } from "@/lib/epa"

// Points added as steps (asked 2026-12-30, in place of a plain list on a player's page): from zero, each part of the game up or down from
// where the one before left off, ending at the total.

export const PART_STEPS: [keyof Parts, string][] = [["shots", "Shots"], ["passes", "Passes"], ["turnovers", "Turnovers"], ["boards", "Off. rebounds"], ["defense", "Defense"]]
export interface Step { key: keyof Parts | "total"; label: string; from: number; to: number; value: number }

export function waterfall(parts: Parts): Step[] {
  let at = 0
  const steps: Step[] = PART_STEPS.map(([key, label]) => {
    const from = at
    at += parts[key]
    return { key, label, from, to: at, value: parts[key] }
  })
  return [...steps, { key: "total", label: "Points added", from: 0, to: at, value: at }]
}

/** The part that helps most and the one that costs most, when they do. */
export function bestAndWorst(steps: Step[]): { best: Step | null; worst: Step | null } {
  const parts = steps.filter((s) => s.key !== "total").sort((a, b) => b.value - a.value)
  const best = parts[0]
  const worst = parts[parts.length - 1]
  return { best: best.value >= 0.05 ? best : null, worst: worst.value <= -0.05 ? worst : null }
}
