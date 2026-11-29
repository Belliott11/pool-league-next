import { afterAll, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"
const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }

// Next season has no power rankings (asked 2026-11-29). Until a new season is started nothing changes; after it, ratings come from that
// season's results, starting from last year's rating, and a player with no games yet keeps last year's.
it("the rating keeps last year's until next season, then follows that season's results", async () => {
  const { seasonRating, PRIOR_GAMES } = await import("@/lib/matchup")
  expect(seasonRating(40, undefined)).toBe(40)
  expect(seasonRating(40, { w: 0, gp: 0 })).toBe(40)
  // Six straight wins: half way from the prior to the top.
  expect(seasonRating(40, { w: PRIOR_GAMES, gp: PRIOR_GAMES })).toBeCloseTo(70, 6)
  expect(seasonRating(40, { w: 0, gp: 30 })).toBeLessThan(10)
})

it.skipIf(!existsSync(FILE))("a pretend next season on live data", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8"))
  const state = (raw.data ?? raw) as PooleanState
  const m = await import("@/lib/matchup")
  afterAll(() => {
    m.setSeasonStart(null)
    m.setAppGames(state.games)
  })
  m.setAppGames(state.games)
  m.setSeasonStart(null)
  const before = { ben: m.powerOf("ben"), zach: m.getRealMatchupModel()!.lookups.pctOf("zach"), adam: m.getRealMatchupModel()!.lookups.pctOf("adam") }
  expect(m.ratingsFromResults()).toBe(false)
  // A start date inside last summer does not count as next season.
  m.setSeasonStart("2026-07-20")
  expect(m.ratingsFromResults()).toBe(false)

  // Next season: Zach wins eight straight against Ben; Adam does not play.
  const g = (i: number): Game => ({ ...base, id: `n${i}`, date: `2027-06-0${1 + Math.floor(i / 3)}`, teamA: ["zach"], teamB: ["ben"], liveScores: [{ pid: "zach", points: 21 }, { pid: "ben", points: 15 }] }) as unknown as Game
  m.setAppGames([...state.games, ...Array.from({ length: 8 }, (_, i) => g(i))])
  m.setSeasonStart("2027-06-01")
  expect(m.ratingsFromResults()).toBe(true)
  const L = m.getRealMatchupModel()!.lookups
  expect(L.priorOf("zach")).toBeCloseTo(before.zach, 6) // last year's rating is the starting point
  expect(L.pctOf("zach")).toBeGreaterThan(before.zach + 20)
  expect(L.pctOf("ben")).toBeLessThan(L.priorOf("ben") - 20)
  expect(L.pctOf("adam")).toBeCloseTo(before.adam, 6) // no games this season: last year's rating
  expect(m.powerOf("zach")).toBeCloseTo(L.pctOf("zach"), 6) // sorting follows the rating, not the old ranking
  expect(before.ben).toBe(L.rankPctOf("ben")) // before the switch, powerOf was the room's ranking
  // Calls for next season's games are made from earlier games only: the first one knows nothing of the streak.
  const first = m.backtestPick(g(0))
  const last = m.backtestPick(g(7))
  if (first !== undefined && last !== undefined) expect(last).toBeGreaterThan(first)
})
