import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { LEADERBOARD_DROP, LEADERBOARD_GROUPS, PLAYER_DROP } from "@/lib/panelGroups"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { cardReady, HOT_PLAYERS, HOT_SHOTS, LINEUP_GAMES, TIRE_NIGHTS } = await import("@/lib/waitingCards")
const { ruleChanges } = await import("@/lib/rulebook")

const A = ["a", "b", "c"]
const B = ["d", "e", "f"]
let id = 0
// Every player takes `each` shots.
const game = (date: string, each = 1) => ({
  id: `g${id++}`, date, teamA: A, teamB: B, winner: "A", foulEvents: [], stealEvents: [], turnoverEvents: [], stats: [],
  scoringEvents: Array.from({ length: each }, () => [...A, ...B]).flat().map((p) => ({ id: `e${id++}`, scorerId: p, points: 2, made: true })),
})
const league = (games: object[]) => ({ players: [...A, ...B].map((p) => ({ id: p, name: p })), games, masterVideos: [] }) as unknown as PooleanState
const night = (n: number, games: number) => Array.from({ length: games }, () => game(`2026-07-${String(n + 1).padStart(2, "0")}`))
const nights = (n: number, games: number) => Array.from({ length: n }, (_, i) => night(i, games)).flat()

test("Lineup lab waits for six pairs with four filmed games together", () => {
  expect(cardReady("lineups", league(nights(1, LINEUP_GAMES - 1)))).toBe(false)
  expect(cardReady("lineups", league(nights(1, LINEUP_GAMES)))).toBe(true) // three pairs a side
})

test("Do players tire? waits for four nights that reached a third game", () => {
  expect(cardReady("tire", league(nights(TIRE_NIGHTS - 1, 5)))).toBe(false)
  expect(cardReady("tire", league(nights(TIRE_NIGHTS, 2)))).toBe(false)
  expect(cardReady("tire", league(nights(TIRE_NIGHTS, 3)))).toBe(true)
})

test("Hot and cold waits for six players with thirty shots", () => {
  expect([...A, ...B]).toHaveLength(HOT_PLAYERS)
  expect(cardReady("hotCold", league([game("2026-07-01", HOT_SHOTS - 1)]))).toBe(false)
  expect(cardReady("hotCold", league([game("2026-07-01", HOT_SHOTS)]))).toBe(true)
})

test("Rule changes waits for three filmed games under the new rules", () => {
  const from = ruleChanges().at(-1)!.version.from!
  const old = nights(3, 1)
  const later = (n: number) => Array.from({ length: n }, () => game(from))
  expect(cardReady("rules", league([...old, ...later(2)]))).toBe(false)
  expect(cardReady("rules", league([...old, ...later(3)]))).toBe(true)
})

test("no film at all hides every one", () => {
  for (const c of ["lineups", "tire", "hotCold", "rules"] as const) expect(cardReady(c, league([]))).toBe(false)
})

test("the four that were cut have no home left", () => {
  for (const t of ["Assist Connections", "Consistency", "Self-Creation Full Accounting", "Teammate Context"]) {
    expect(LEADERBOARD_DROP.has(t)).toBe(true)
    expect(LEADERBOARD_GROUPS.some((g) => g.members.some(([m]) => m === t))).toBe(false)
  }
  expect(PLAYER_DROP.has("Self-Creation")).toBe(true)
})

const live = new URL("../../public/test-data.json", import.meta.url)
test.skipIf(!fs.existsSync(live))("live data: which are up", async () => {
  const state = JSON.parse(fs.readFileSync(live, "utf8")) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  setPaceGames(state.games)
  console.log((["lineups", "tire", "hotCold", "rules"] as const).map((c) => `${c} ${cardReady(c, state)}`).join(", "))
})
