import { afterAll, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"
const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }

// Next season's ratings lean on last year's by PRIOR_GAMES games (matchup.ts), a number no real season has tested yet. priorGamesCheck
// (oddsScore.ts) sweeps it over next season's own calls once there are enough of them.
it.skipIf(!existsSync(FILE))("the PRIOR_GAMES check waits for next season, then sweeps it and puts the setting back", async () => {
  const state = JSON.parse(readFileSync(FILE, "utf8")) as PooleanState
  const m = await import("@/lib/matchup")
  const { priorGamesCheck, PRIOR_SWEEP, MIN_SEASON_CALLS } = await import("@/lib/oddsScore")
  afterAll(() => { m.setSeasonStart(null); m.setAppGames(state.games) })
  m.setAppGames(state.games)
  m.setSeasonStart(null)
  expect(priorGamesCheck()).toBeNull()

  // A pretend season: the same four players, sides swapped each game, Zach's side winning three in four.
  const ids = ["zach", "ben", "adam", "evan"]
  const g = (i: number): Game => {
    const [a, b] = i % 2 ? [[ids[0], ids[1]], [ids[2], ids[3]]] : [[ids[0], ids[2]], [ids[1], ids[3]]]
    const aWins = i % 4 !== 3
    return { ...base, id: `p${i}`, date: `2027-06-${String(1 + Math.floor(i / 3)).padStart(2, "0")}`, teamA: a, teamB: b, liveScores: [{ pid: (aWins ? a : b)[0], points: 2 }] } as unknown as Game
  }
  const season = Array.from({ length: MIN_SEASON_CALLS + 4 }, (_, i) => g(i))
  m.setAppGames([...state.games, ...season.slice(0, MIN_SEASON_CALLS - 3)])
  m.setSeasonStart("2027-06-01")
  expect(priorGamesCheck()).toBeNull() // too few calls yet

  m.setAppGames([...state.games, ...season])
  const c = priorGamesCheck()!
  expect(c).not.toBeNull()
  expect(c.rows.map((r) => r.n)).toEqual(PRIOR_SWEEP)
  expect(c.rows.every((r) => Number.isFinite(r.loss) && r.loss > 0)).toBe(true)
  expect(PRIOR_SWEEP).toContain(c.best)
  expect(m.priorGames()).toBe(m.PRIOR_GAMES) // the sweep puts the setting back
})

// When next season has enough nights, this says whether PRIOR_GAMES should move (it skips until then).
it.skipIf(!existsSync(FILE))("PRIOR_GAMES is the best setting on next season's games, or close to it", async () => {
  const state = JSON.parse(readFileSync(FILE, "utf8")) as PooleanState
  const m = await import("@/lib/matchup")
  m.setAppGames(state.games)
  m.setSeasonStart(state.currentSeasonStartedAt)
  const { priorGamesCheck } = await import("@/lib/oddsScore")
  const c = priorGamesCheck()
  if (!c) return
  const shipped = c.rows.find((r) => r.n === m.PRIOR_GAMES)!.loss
  const best = Math.min(...c.rows.map((r) => r.loss))
  expect(shipped - best, `PRIOR_GAMES ${m.PRIOR_GAMES} scores ${shipped.toFixed(3)}; ${c.best} scores ${best.toFixed(3)}. Move PRIOR_GAMES in matchup.ts.`).toBeLessThan(0.01)
})
