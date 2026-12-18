import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const shot = (id: string, scorerId: string, points: number, made: boolean, videoTime: number) => ({ id, scorerId, points, made, videoTime, defenderIds: [] })
const tov = (id: string, playerId: string, turnoverType: string, videoTime: number, o: Record<string, unknown> = {}) => ({ id, playerId, turnoverType, videoTime, ...o })
const game = (id: string, date: string, scoringEvents: unknown[], turnoverEvents: unknown[], stealEvents: unknown[] = []) =>
  ({ id, date, teamA: ["x", "w"], teamB: ["y", "z"], winner: "A", stats: [], foulEvents: [], scoringEvents, turnoverEvents, stealEvents }) as unknown as Game

describe("how players lose the ball", () => {
  it("counts live-ball turnovers by kind and what the other team scored off each", async () => {
    const { turnoverKinds, pointsOff } = await import("@/lib/turnoverKinds")
    const g = game(
      "g1",
      "2027-06-01",
      [shot("s1", "x", 2, true, 5), shot("s2", "y", 3, true, 12), shot("s3", "x", 2, false, 30), shot("s4", "w", 2, true, 50)],
      [
        tov("t1", "x", "badPass", 10), // y's 3 next: 3 points off it
        tov("t2", "x", "badPass", 20, { stealEventId: "st1" }), // next is y's turnover: nothing off it
        tov("t3", "y", "lostHandle", 25),
        tov("t4", "x", "stripped", 40), // w scores next, his own team: order unknown
        tov("t5", "x", "badPass", 60), // nothing after it
        tov("t7", "w", "lostHandle", 61),
        tov("t8", "w", "stripped", 62),
        tov("t9", "w", "lostHandle", 63),
        tov("t10", "w", "stripped", 64),
        tov("t6", "y", "badPass", 8, { missEventId: "s9" }), // a miss out of bounds: not a turnover
      ],
      [{ id: "st1", playerId: "z", videoTime: 20 }],
    )
    expect(pointsOff(g, "t1")).toBe(3)
    expect(pointsOff(g, "t2")).toBe(0)
    expect(pointsOff(g, "t4")).toBeNull()
    expect(pointsOff(g, "t5")).toBeNull()
    const state = { players: ["x", "w", "y", "z"].map((id) => ({ id, name: id.toUpperCase() })), games: [g] } as unknown as PooleanState
    const k = turnoverKinds(state)
    expect(k.total).toBe(9)
    const bad = k.league.find((l) => l.kind === "badPass")!
    expect(bad.n).toBe(3)
    expect(bad.share).toBeCloseTo(3 / 9)
    expect(bad.stolen).toBeCloseTo(1 / 3)
    expect(bad.known).toBe(2)
    expect(bad.pointsOff).toBeCloseTo(1.5)
    const x = k.rows.find((r) => r.id === "x")!
    expect(x.n).toBe(4)
    expect(x.games).toBe(1)
    expect(x.kinds).toMatchObject({ badPass: 3, stripped: 1 })
    expect(x.usual).toEqual(["badPass"])
    // Most turnovers first; the plays to watch are that player's own.
    expect(k.rows[0].id).toBe("x")
    expect(x.plays.every((p) => p.player === "x" && p.kind === "turnover")).toBe(true)
    // A tie names both kinds.
    expect(k.rows.find((r) => r.id === "w")!.usual).toEqual(["lostHandle", "stripped"])
    // Under MIN_TOV turnovers nobody gets a usual kind named.
    expect(k.rows.find((r) => r.id === "y")!.usual).toEqual([])
  })

  it.skipIf(!fs.existsSync("public/test-data.json"))("covers every live-ball turnover on live data", async () => {
    const { turnoverKinds } = await import("@/lib/turnoverKinds")
    const { filmedGames } = await import("@/lib/filmed")
    const { setFilters } = await import("@/lib/filters")
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    setFilters({ imbalanced: true, outliers: true })
    const k = turnoverKinds(state)
    const live = filmedGames(state).flatMap((g) => g.turnoverEvents.filter((t) => !t.missEventId)).length
    expect(k.total).toBe(live)
    expect(k.league.reduce((s, l) => s + l.n, 0)).toBe(k.total)
    expect(k.rows.reduce((s, r) => s + r.n, 0)).toBe(k.total)
  })
})
