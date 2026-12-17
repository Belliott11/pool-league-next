import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const g = (id: string, date: string, a: string[], b: string[]): Game =>
  ({ id, date, teamA: a, teamB: b, winner: "A", stats: [], turnoverEvents: [], stealEvents: [], foulEvents: [], scoringEvents: [] }) as unknown as Game

describe("ring rust", () => {
  it("counts days since each player's previous night, the same for every game that night", async () => {
    const { restDays } = await import("@/lib/ringRust")
    const state = { players: [], games: [g("1", "2030-06-01", ["a"], ["b"]), g("2", "2030-06-08", ["a"], ["c"]), g("3", "2030-06-08", ["a"], ["b"]), g("4", "2030-06-29", ["b"], ["c"])] } as unknown as PooleanState
    const rest = restDays(state, [])
    expect(rest.get("2|a")).toBe(7)
    expect(rest.get("3|a")).toBe(7)
    expect(rest.get("3|b")).toBe(7)
    expect(rest.get("4|b")).toBe(21)
    expect(rest.get("4|c")).toBe(21)
    expect(rest.has("1|a")).toBe(false) // no earlier night on record
  })

  it("reads the old site's results as nights played", async () => {
    const { restDays } = await import("@/lib/ringRust")
    const state = { players: [], games: [g("1", "2030-06-10", ["a"], ["b"])] } as unknown as PooleanState
    const rest = restDays(state, [{ n: 1, date: "2030-06-03", a: ["a"], b: ["z"], w: "A" }])
    expect(rest.get("1|a")).toBe(7)
    expect(rest.has("1|b")).toBe(false)
  })

  it("puts each gap in its band", async () => {
    const { bandOf } = await import("@/lib/ringRust")
    expect(bandOf(1)).toBe("week")
    expect(bandOf(7)).toBe("week")
    expect(bandOf(8)).toBe("two")
    expect(bandOf(14)).toBe("two")
    expect(bandOf(15)).toBe("long")
    expect(bandOf(60)).toBe("long")
    expect(bandOf(61)).toBe("season")
  })

  it.skipIf(!fs.existsSync("public/test-data.json"))("works out on live data", async () => {
    const { ringRust } = await import("@/lib/ringRust")
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const r = ringRust(state)
    const shots = r.bands.reduce((a, b) => a + b.shots, 0)
    expect(shots).toBeGreaterThan(50)
    for (const p of r.players) expect(Math.abs(p.gap)).toBeLessThan(Math.abs(p.long - p.short) + 1e-9)
  })
})
