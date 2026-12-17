import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

describe("where each player adds value", () => {
  it("puts each shot in its zone by value and spot", async () => {
    const { zoneOfShot } = await import("@/lib/valueMap")
    expect(zoneOfShot(2, { x: 50, y: 10 })).toBe("close")
    expect(zoneOfShot(2, { x: 20, y: 40 })).toBe("2-left")
    expect(zoneOfShot(2, { x: 50, y: 45 })).toBe("2-middle")
    expect(zoneOfShot(2, { x: 80, y: 40 })).toBe("2-right")
    expect(zoneOfShot(3, { x: 10, y: 60 })).toBe("3-left")
    expect(zoneOfShot(3, { x: 50, y: 90 })).toBe("3-middle")
    expect(zoneOfShot(3, { x: 90, y: 60 })).toBe("3-right")
    expect(zoneOfShot(3, { x: 50, y: 10 })).toBe("3-middle") // a 3 is never "close", whatever the spot says
    expect(zoneOfShot(2, null)).toBeNull()
  })

  it("leans a player's zone toward the league's by LEAN shots", async () => {
    const { leaned, LEAN } = await import("@/lib/valueMap")
    expect(leaned(1, 0, 0)).toBe(0)
    expect(leaned(1, 0, LEAN)).toBeCloseTo(0.5, 9)
    expect(leaned(-0.3, 0.1, 1000)).toBeCloseTo(-0.3 + 0.4 * (LEAN / (1000 + LEAN)), 9)
  })

  it.skipIf(!fs.existsSync("public/test-data.json"))("adds up on live data", async () => {
    const { valueMap, ZONES } = await import("@/lib/valueMap")
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const m = valueMap(state)
    expect(ZONES.some((z) => m.league[z].shots > 0)).toBe(true)
    for (const r of m.rows) for (const z of ZONES) {
      const c = r.zones[z]
      if (!c) continue
      expect(c.shots).toBeGreaterThan(0)
      expect(Math.abs(c.vsLeague)).toBeLessThan(4)
    }
  })
})
