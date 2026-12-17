import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

describe("where misses go, by spot", () => {
  it("leans a shooter's shares toward the league's by LEAN misses and keeps them adding to one", async () => {
    const { leanShares, LEAN } = await import("@/lib/missMap")
    const league = { out: 0.4, kept: 0.2, lost: 0.4 }
    expect(leanShares({ out: 0, kept: 0, lost: 0 }, league)).toEqual(league)
    const half = leanShares({ out: LEAN, kept: 0, lost: 0 }, league)
    expect(half.out).toBeCloseTo(0.7, 9)
    expect(half.kept).toBeCloseTo(0.1, 9)
    expect(half.out + half.kept + half.lost).toBeCloseTo(1, 9)
  })

  it.skipIf(!fs.existsSync("public/test-data.json"))("counts every logged miss once on live data", async () => {
    const { missMap, ZONES } = await import("@/lib/missMap")
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const m = missMap(state)
    const total = ZONES.reduce((s, z) => s + m.league[z].misses, 0)
    expect(total).toBeGreaterThan(50)
    for (const z of ZONES) {
      const c = m.league[z]
      if (!c.misses) continue
      expect(c.out + c.kept + c.lost).toBeCloseTo(1, 9)
    }
    // Every player's misses add back to the league's.
    for (const z of ZONES) expect(m.rows.reduce((s, r) => s + (r.zones[z]?.misses ?? 0), 0)).toBe(m.league[z].misses)
    // The live data's known gap: missed 3s go out of bounds more often than missed 2s.
    const share = (pts: 2 | 3) => {
      const zs = ZONES.filter((z) => (pts === 3) === z.startsWith("3"))
      const n = zs.reduce((s, z) => s + m.league[z].misses, 0)
      return zs.reduce((s, z) => s + m.league[z].out * m.league[z].misses, 0) / n
    }
    expect(share(3)).toBeGreaterThan(share(2))
  })
})
