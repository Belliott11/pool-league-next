import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"
const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }
// After the old site's list ends, so these count as this site's own results.
const game = (id: string, winner: "A" | "B", a: number, b: number, extra: Partial<Game> = {}): Game =>
  ({ ...base, id, date: "2027-06-0" + id.slice(1), teamA: ["x"], teamB: ["y"], winner, liveScores: [{ pid: "x", points: a }, { pid: "y", points: b }], ...extra }) as Game

it("keeps a final score only when it agrees with who won, and sorts closest and blowouts by margin", async () => {
  const { evenLists, matchups } = await import("@/lib/evenTeams")
  const state = { players: [{ id: "x", name: "X" }, { id: "y", name: "Y" }], games: [game("g1", "A", 21, 19), game("g2", "B", 7, 21), game("g3", "A", 7, 18), game("g4", "A", 21, 10, { stoppedEarly: true }), game("g5", "A", 21, 5, { test: true })] } as PooleanState
  const mine = matchups(state).filter((m) => m.gameId)
  expect(mine.map((m) => [m.gameId, m.score])).toEqual([["g1", [21, 19]], ["g2", [7, 21]], ["g3", null], ["g4", null]])
  const l = evenLists(state)
  expect(l.closest.map((m) => m.gameId)).toEqual(["g1", "g2"])
  expect(l.blowouts.map((m) => m.gameId)).toEqual(["g2", "g1"])
})

it.skipIf(!existsSync(FILE))("finds the July 29 upsets and the August 16 blowout in the live data", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8"))
  const state = (raw.data ?? raw) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  setPaceGames(state.games)
  const m = await import("@/lib/matchup")
  m.setAppGames(state.games)
  const { evenLists, favChance } = await import("@/lib/evenTeams")
  const l = evenLists(state)
  expect(l.called).toBeGreaterThanOrEqual(40)
  expect(favChance(l.upsets[0])!).toBeGreaterThan(0.9)
  expect(l.blowouts[0].score).toEqual([19, 6])
  for (const x of [...l.closest, ...l.blowouts]) expect((x.score![0] > x.score![1] ? "A" : "B")).toBe(x.winner)
  expect(favChance(l.even[0])!).toBeLessThan(0.55)
})
