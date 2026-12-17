import { describe, expect, it } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

const LIVE = "public/test-data.json"

describe("the 3-point line", () => {
  it.skipIf(!fs.existsSync(LIVE))("is a straight line across the pool: every logged 2 is short of it and every 3 beyond it", async () => {
    const { THREE_LINE } = await import("@/lib/court")
    const state = JSON.parse(fs.readFileSync(LIVE, "utf8")) as PooleanState
    const shots = state.games.flatMap((g) => g.scoringEvents ?? []).filter((e) => e.shotLocation && (e.points === 2 || e.points === 3))
    expect(shots.length).toBeGreaterThan(50)
    for (const e of shots) expect(e.shotLocation!.y >= THREE_LINE).toBe(e.points === 3)
  })
})
