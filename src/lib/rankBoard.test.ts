import { expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }
// After the old site's list ends, so these are this site's own results.
const game = (id: string, date: string, winner: "A" | "B"): Game => ({ ...base, id, date, teamA: ["x"], teamB: ["y"], winner }) as unknown as Game

it("ranks by season and stat, and lists anyone short of the minimum under the line", async () => {
  const { rankBoard, boardSeasons } = await import("@/lib/rankBoard")
  const state = {
    players: [{ id: "x", name: "X" }, { id: "y", name: "Y" }],
    games: [game("a", "2027-06-01", "A"), game("b", "2027-06-01", "A"), game("c", "2027-06-08", "B"), game("d", "2028-06-01", "B"), game("e", "2028-06-02", "B")],
  } as PooleanState
  expect(boardSeasons(state).slice(0, 2)).toEqual(["2028", "2027"])
  const wins27 = rankBoard(state, "wins", "2027")
  expect(wins27.map((r) => [r.id, r.value, r.sample])).toEqual([["x", 2, "2-1"], ["y", 1, "1-2"]])
  expect(rankBoard(state, "wins", "2028")[0]).toMatchObject({ id: "y", value: 2 })
  // Win rate needs 5 games: 3 in 2027 is not enough, all time has 5.
  expect(rankBoard(state, "winPct", "2027").every((r) => !r.qualified)).toBe(true)
  const all = rankBoard(state, "winPct", "all")
  expect(all.every((r) => r.qualified)).toBe(true)
  expect(all[0]).toMatchObject({ id: "y", sample: "3-2" })
})
