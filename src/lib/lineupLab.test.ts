import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const shot = (id: string, scorerId: string, points: number, made: boolean) => ({ id, scorerId, points, made, defenderIds: [] })
const game = (id: string, teamA: string[], teamB: string[], winner: "A" | "B", scoringEvents: unknown[]) =>
  ({ id, date: "2027-06-01", teamA, teamB, winner, stats: [], foulEvents: [], turnoverEvents: [], stealEvents: [], scoringEvents }) as unknown as Game

describe("lineup lab", () => {
  it("counts every pair's trips, points and points allowed, leaned on the league", async () => {
    const { lineupLab, LEAN, PER } = await import("@/lib/lineupLab")
    // x and w score 4 on 2 trips and allow 0 on 2; y and z the other way round. Twice.
    const evs = [shot("a", "x", 2, true), shot("b", "y", 2, false), shot("c", "w", 2, true), shot("d", "z", 2, false)]
    const g1 = game("g1", ["x", "w"], ["y", "z"], "A", evs)
    const g2 = game("g2", ["x", "w"], ["y", "z"], "A", evs)
    const state = { players: ["x", "w", "y", "z"].map((id) => ({ id, name: id })), games: [g1, g2] } as unknown as PooleanState
    const { rows, league } = lineupLab(state, 2)
    expect(league).toBeCloseTo((8 / 8) * PER)
    expect(rows.map((r) => r.ids.join())).toEqual(["w,x", "y,z"])
    const top = rows[0]
    expect([top.games, top.wins, top.trips, top.pts, top.oppTrips, top.oppPts]).toEqual([2, 2, 4, 8, 4, 0])
    expect(top.off).toBeCloseTo(((8 + 1 * LEAN) / (4 + LEAN)) * PER)
    expect(top.def).toBeCloseTo(((0 + 1 * LEAN) / (4 + LEAN)) * PER)
    expect(top.net).toBeCloseTo(top.off - top.def)
    expect(rows[1].net).toBeCloseTo(-top.net)
    // One game together is not enough.
    expect(lineupLab({ ...state, games: [g1] }, 2).rows).toEqual([])
    // Trios need three on a side.
    expect(lineupLab(state, 3).rows).toEqual([])
  })
})
