import { describe, expect, it } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

const shot = (id: string, o: Record<string, unknown>) => ({ id, scorerId: "s", points: 2, made: false, ...o })
const g = (id: string, events: unknown[], extra: Record<string, unknown> = {}): Game =>
  ({ id, date: "2030-06-01", teamA: ["a", "c"], teamB: ["b", "d"], winner: "A", stats: [], scoringEvents: events, ...extra }) as unknown as Game

describe("board battles", () => {
  it("counts each tagged rebound contest as a win for the rebounder and a loss for each contester", async () => {
    const { boardBattles, boardRecord } = await import("@/lib/boardBattles")
    const state = {
      players: [],
      games: [
        g("1", [
          shot("1", { rebounderId: "a", reboundContesterIds: ["b"] }),
          shot("2", { rebounderId: "b", reboundContesterIds: ["a", "d"] }),
          shot("3", { rebounderId: "a", reboundContesterIds: ["b"] }),
          shot("4", { rebounderId: "a", reboundNoContest: true }), // nobody contested
          shot("5", { made: true, rebounderId: "a", reboundContesterIds: ["b"] }), // a make has no rebound
          shot("6", { rebounderId: "a", reboundContesterIds: ["b"], turnoverEventId: "t" }), // out of bounds
        ]),
        g("2", [shot("7", { rebounderId: "a", reboundContesterIds: ["b"] })], { test: true }), // test games never count
        g("3", [shot("8", { rebounderId: "a", reboundContesterIds: ["b"] })], { liveInProgress: true }), // nor live ones
      ],
    } as unknown as PooleanState
    const wins = boardBattles(state)
    expect(boardRecord(wins, "a", "b")).toEqual({ wins: 2, losses: 1 })
    expect(boardRecord(wins, "b", "a")).toEqual({ wins: 1, losses: 2 })
    expect(boardRecord(wins, "b", "d")).toEqual({ wins: 1, losses: 0 })
    expect(boardRecord(wins, "a", "c")).toEqual({ wins: 0, losses: 0 }) // never met on a board
    expect(boardRecord(wins, "d", "b")).toEqual({ wins: 0, losses: 1 })
  })
})
