import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { basketsInOrder, bettingBoard, liveChances, livePrice, settle, STAKE, threeLines } = await import("@/lib/bets")

// Live baskets with tap times, so their order is the time order whatever order the arrays hold them in.
const game = (id: string, date: string, baskets: [string, number][], extra: Partial<Game> = {}): Game =>
  ({ id, date, teamA: ["a", "c"], teamB: ["b", "d"], liveTarget: 7, stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [], liveScores: baskets.map(([pid, points], i) => ({ pid, points, at: 1000 + i })), ...extra }) as unknown as Game

describe("bets", () => {
  const past = [game("g1", "2027-06-01", [["a", 3], ["b", 2], ["a", 2], ["a", 2]]), game("g2", "2027-06-02", [["c", 2], ["a", 3], ["a", 2], ["d", 2]])]
  const done = game("g3", "2027-06-03", [["b", 2], ["a", 3], ["a", 2], ["c", 2]])
  const state = { players: [], games: [...past, done] } as unknown as PooleanState

  it("puts live baskets in the order they were tapped, friends' baskets included", () => {
    const g = { ...done, liveScores: [{ pid: "a", points: 3, at: 2000 }], scorekeeperScores: [{ pid: "b", points: 2, at: 1000 }] } as unknown as Game
    expect(basketsInOrder(g).map((b) => b.pid)).toEqual(["b", "a"])
  })

  it("leans each 3s line on the league's rate and rounds down to a half", () => {
    const lines = threeLines(state, done)
    // a made 2 threes over 14 points of target; the league 2 over 56. Leaning by 3 games of 7: (2 + 2/56 * 21) / (14 + 21) = 0.079 a point, 0.55 in 7.
    expect(lines.get("a")).toBe(0.5)
    expect(lines.get("b")).toBe(0.5)
  })

  it("prices a live bet at the odds then: right pays what the other side had, wrong costs what yours had", () => {
    const p = liveChances(done)
    expect(p).toHaveLength(5)
    expect(p[4]).toBe(1) // 9-2 ends a game to 7
    const price = livePrice(done, 1, "A")!
    expect(price.q).toBeCloseTo(p[1])
    expect(price.win + price.lose).toBe(100)
  })

  it("settles every kind from the league data, and the board adds it up", () => {
    const firstPays = STAKE * 3
    const bets = [
      { gameId: "g3", kind: "first" as const, key: "first", voter: "z", pick: "b" }, // b scored first: right
      { gameId: "g3", kind: "threes" as const, key: "a", voter: "z", pick: "over" }, // a made 1 over 0.5: right
      { gameId: "g3", kind: "threes" as const, key: "a", voter: "a", pick: "over" }, // a bet on their own line: left out
      { gameId: "g3", kind: "live" as const, key: "1", voter: "y", pick: "B" }, // B lost: costs B's chance after 1 basket
    ]
    expect(settle(state, bets[0])).toMatchObject({ right: true, points: firstPays })
    expect(settle(state, bets[1])).toMatchObject({ right: true, points: STAKE })
    expect(settle(state, bets[2])).toBeNull()
    const live = settle(state, bets[3])!
    expect(live.right).toBe(false)
    expect(live.points).toBe(-livePrice(done, 1, "B")!.lose)
    const board = bettingBoard(state, [], bets)
    expect(board[0]).toMatchObject({ voter: "z", points: firstPays + STAKE, right: 2, bets: 2 })
    expect(board[1]).toMatchObject({ voter: "y", right: 0, bets: 1 })
  })

  it("counts only the games inside a window of dates", () => {
    const bets = [{ gameId: "g3", kind: "first" as const, key: "first", voter: "z", pick: "b" }]
    expect(bettingBoard(state, [], bets, { after: "2027-06-03" })).toEqual([])
    expect(bettingBoard(state, [], bets, { after: "2027-06-02", through: "2027-06-03" })).toHaveLength(1)
    expect(bettingBoard(state, [], bets, { through: "2027-06-02" })).toEqual([])
  })

  it("leaves a game that is still live out of the board", () => {
    const live = { ...done, id: "g4", liveInProgress: true } as unknown as Game
    const s = { ...state, games: [...state.games, live] } as unknown as PooleanState
    expect(settle(s, { gameId: "g4", kind: "live", key: "0", voter: "z", pick: "A" })).toBeNull()
  })
})
