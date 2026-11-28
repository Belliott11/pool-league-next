import { describe, expect, it } from "vitest"
import { formatHeightIn, planPartyNight } from "@/lib/balance"

describe("party night planner", () => {
  it("fills every game, sits the extras and spreads games evenly", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"]
    const { games, summary, others } = planPartyNight(ids, 3, 7, (id) => id)
    expect(games).toHaveLength(7)
    for (const g of games) {
      expect(g.a).toHaveLength(3)
      expect(g.b).toHaveLength(3)
      expect(g.sitting).toHaveLength(1)
      expect(new Set([...g.a, ...g.b, ...g.sitting]).size).toBe(7)
    }
    const played = summary.map((s) => s.games)
    expect(Math.max(...played) - Math.min(...played)).toBeLessThanOrEqual(1)
    expect(played.reduce((a, x) => a + x, 0)).toBe(7 * 6)
    expect(summary.map((s) => s.id)).toEqual(ids) // sorted by name
    expect(others).toBe(6)
  })
  it("puts everyone in with no size given", () => {
    const { games } = planPartyNight(["a", "b", "c", "d", "e"], 0, 2, (id) => id)
    for (const g of games) expect([g.a.length, g.b.length, g.sitting.length]).toEqual([3, 2, 0])
  })
  it("writes heights in feet and inches", () => {
    expect(formatHeightIn(70)).toMatch(/5.*10/)
  })
})
