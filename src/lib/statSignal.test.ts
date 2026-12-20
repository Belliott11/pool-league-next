import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

let n = 0
const shot = (scorerId: string, points: number, made: boolean) => ({ id: `e${n++}`, scorerId, points, made, defenderIds: [] })
const game = (date: string, teamA: string[], teamB: string[], scoringEvents: unknown[], winner: "A" | "B") =>
  ({ id: `g${n++}`, date, teamA, teamB, winner, stats: [], foulEvents: [], turnoverEvents: [], stealEvents: [], scoringEvents }) as unknown as Game

// Six players over eight nights. Each player's share of 3s is fixed (p1 all 3s ... p6 none), so it agrees with itself; whether a shot
// goes in is a coin each night, so shooting % does not.
const ps = ["p1", "p2", "p3", "p4", "p5", "p6"]
const threes: Record<string, number> = { p1: 4, p2: 3, p3: 3, p4: 1, p5: 1, p6: 0 }
const nights = Array.from({ length: 8 }, (_, k) => {
  const date = `2027-06-${String(k + 1).padStart(2, "0")}`
  const a = k % 2 ? ["p1", "p4", "p5"] : ["p1", "p2", "p6"]
  const b = ps.filter((p) => !a.includes(p))
  const evs = ps.flatMap((p, i) => Array.from({ length: 4 }, (_, j) => shot(p, j < threes[p] ? 3 : 2, (i + j + k) % 2 === 0)))
  return game(date, a, b, evs, "A") // p1's team always wins
})
const state = { players: ps.map((id) => ({ id, name: id })), games: nights } as unknown as PooleanState

describe("which stats mean something", () => {
  it("settles a stat that agrees with itself, not one that is chance", async () => {
    const { statSignal } = await import("@/lib/statSignal")
    const by = Object.fromEntries(statSignal(state).map((s) => [s.key, s]))
    expect(by.threeShare.r).toBeGreaterThan(0.9)
    expect(by.threeShare.settle).not.toBeNull()
    expect(by.threeShare.settle!).toBeLessThan(1)
    expect(by.threeShare.players).toBe(6)
  })

  it("calls each game from earlier nights only", async () => {
    const { statSignal, MIN_BEFORE } = await import("@/lib/statSignal")
    const by = Object.fromEntries(statSignal(state).map((s) => [s.key, s]))
    // Nobody has MIN_BEFORE games before the first MIN_BEFORE nights, so those are never called.
    expect(by.threeShare.calls).toBeLessThanOrEqual(nights.length - MIN_BEFORE)
    expect(by.threeShare.calls).toBeGreaterThan(0)
  })
})
