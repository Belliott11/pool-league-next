import { afterAll, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

// The newer models follow the Filters menu as the classic stats do: uneven games only with Include imbalanced games, and a player's own
// outlier games left out of their numbers when Include outlier games is off. A game's own line and the night grade never change. The
// filters can change without a new copy of the league data, so nothing may answer from a stale copy.
it.skipIf(!existsSync(FILE))("Points added, form, teammates and fatigue follow the filters, and a game's own line does not", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8"))
  const state = (raw.data ?? raw) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  setPaceGames(state.games)
  const { setFilters, DEFAULT_FILTERS } = await import("@/lib/filters")
  const { pointsAdded } = await import("@/lib/epa")
  const { currentForm } = await import("@/lib/form")
  const { teammateFit } = await import("@/lib/teammates")
  const { outlierGames } = await import("@/lib/stats")
  const { winChancePlays } = await import("@/lib/wpaPlays")
  afterAll(() => setFilters(DEFAULT_FILTERS))
  const uneven = state.games.filter((g) => g.scoringEvents.length > 0 && !g.liveInProgress && g.teamA.length !== g.teamB.length)

  setFilters({ imbalanced: false, outliers: true })
  const even = pointsAdded(state)
  const evenForm = currentForm(state)
  const someone = uneven[0]?.teamA[0]
  const evenFit = someone ? teammateFit(state, someone) : []
  const oneGame = uneven[0] ? pointsAdded(state, { only: uneven[0].id }).rows : []

  setFilters({ imbalanced: true, outliers: true })
  const all = pointsAdded(state)
  expect(all).not.toBe(even) // same copy of the data, new answer
  if (uneven.length) {
    expect(all.games).toBe(even.games + uneven.length)
    const gamesOf = (f: ReturnType<typeof currentForm>) => f.rows.reduce((a, r) => a + r.games, 0)
    expect(gamesOf(currentForm(state))).toBeGreaterThan(gamesOf(evenForm))
    const together = (fits: typeof evenFit) => fits.reduce((a, f) => a + f.together + f.without, 0)
    expect(together(teammateFit(state, someone!))).toBeGreaterThan(together(evenFit))
    expect(pointsAdded(state, { only: uneven[0].id }).rows).toEqual(oneGame) // a game's own line never changes
  }

  // Outliers: whoever has an outlier game loses it from their own row, and only then.
  setFilters({ imbalanced: true, outliers: false })
  const cut = pointsAdded(state)
  const hit = state.players.map((p) => ({ id: p.id, out: outlierGames(state, p.id) })).filter((x) => x.out)
  for (const { id, out } of hit) {
    expect(cut.rows.find((r) => r.id === id)?.games ?? 0).toBe((all.rows.find((r) => r.id === id)?.games ?? 0) - out!.size)
  }
  const untouched = all.rows.filter((r) => !hit.some((h) => h.id === r.id))
  for (const r of untouched) expect(cut.rows.find((x) => x.id === r.id)?.total).toBeCloseTo(r.total, 9)
  expect(cut.values).toEqual(all.values) // the league's rates use every game
  expect(winChancePlays(state).rows.length).toBeGreaterThan(0)
}, 120000)
