import { describe, expect, it } from "vitest"
import { liveOpenForVotes, openForVotes, pickemStandings, type Vote } from "@/lib/pickem"
import type { Game, PooleanState } from "@/lib/types"

const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }
const game = (id: string, extra: Partial<Game> = {}): Game => ({ ...base, id, date: "2026-10-01", teamA: ["x"], teamB: ["y"], ...extra }) as Game
const state = (games: Game[]): PooleanState => ({ players: [{ id: "x", name: "X" }, { id: "y", name: "Y" }], games }) as PooleanState
const won = (side: "A" | "B") => ({ liveScores: [{ pid: side === "A" ? "x" : "y", points: 2 }] })

describe("Pick'em", () => {
  it("keeps a live game open until its first basket, and never a test game", () => {
    expect(liveOpenForVotes(game("g", { liveInProgress: true }))).toBe(true)
    expect(liveOpenForVotes(game("g", { liveInProgress: true, liveScores: [{ pid: "x", points: 2 }] }))).toBe(false)
    expect(liveOpenForVotes(game("g", { liveInProgress: true, test: true }))).toBe(false)
    expect(liveOpenForVotes(game("g", { liveInProgress: true, teamB: [] }))).toBe(false)
  })
  it("lists planned and fresh live games, not finished ones", () => {
    const s = state([game("planned"), game("live", { liveInProgress: true }), game("done", won("A"))])
    expect(openForVotes(s).map((g) => g.id)).toEqual(["planned", "live"])
  })
  it("scores votes on finished games only, and the model on the same games", () => {
    const s = state([game("a", { ...won("A"), prediction: { pA: 0.7 } as Game["prediction"] }), game("b", { ...won("B"), prediction: { pA: 0.6 } as Game["prediction"] }), game("open")])
    const votes: Vote[] = [
      { gameId: "a", voter: "ben", pick: "A" },
      { gameId: "b", voter: "ben", pick: "B" },
      { gameId: "a", voter: "zach", pick: "B" },
      { gameId: "open", voter: "zach", pick: "A" },
    ] as Vote[]
    const { rows, model } = pickemStandings(s, votes)
    expect(rows).toEqual([
      { voter: "ben", right: 2, total: 2, odds: 1, beat: 1 },
      { voter: "zach", right: 0, total: 1, odds: 1, beat: 0 },
    ])
    expect(model).toEqual({ right: 1, total: 2 })
  })
})
