import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { defenseLoad } from "@/lib/defenseLoad"
import { ENOUGH_PLAYERS, ENOUGH_PLAYS, enoughFilm } from "@/lib/enoughFilm"
import { pointsAdded } from "@/lib/epa"
import { shotGrid } from "@/lib/shotGrid"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"
import { bestAndWorst, waterfall } from "@/lib/waterfall"

// The charts that replaced tables on 2026-12-30: who takes on the most, shot types, Points added as steps, and panels waiting for film.

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

let n = 0
const shot = (scorerId: string, points: 2 | 3, more: Partial<ScoringEvent> = {}) => ({ id: `s${n++}`, scorerId, points, made: true, ...more }) as ScoringEvent
const game = (events: ScoringEvent[]) =>
  ({ id: `g${n++}`, date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: events, stats: [], winner: "A", liveTarget: 12 }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState

test("who takes on the most: a share of the guarding over an even share, beaten shots left out", () => {
  const by = (d: string[], more = {}) => shot("b", 2, { defenderIds: d, contestLevel: "medium", ...more })
  const evs = [...Array.from({ length: 12 }, () => by(["a"])), ...Array.from({ length: 6 }, () => by(["c"])), by(["a", "c"]), by(["a", "c"]), by(["c"], { contestLevel: "beat" })]
  const rows = defenseLoad(stateOf([game(evs)]))
  expect(rows.map((r) => [r.id, r.load, r.shots])).toEqual([["a", 1.3, 13], ["c", 0.7, 8]]) // 13 and 7 of 20, an even share being 10; a double team is half a shot each
  expect(rows.map((r) => r.sure)).toEqual([true, false]) // under ten guarded is a hollow dot
  expect(defenseLoad(stateOf([game(evs.slice(0, 10))]))).toEqual([]) // an even share of 5 is too few
})

test("shot types: shares, points a shot, and a color that leans on the league's average shot", () => {
  const evs = [...Array.from({ length: 6 }, () => shot("a", 2, { shotType: "drive" })), ...Array.from({ length: 6 }, () => shot("a", 3, { shotType: "deepHeave", made: false })), shot("b", 2, { made: false })]
  const g = shotGrid(stateOf([game(evs)]))
  expect(g.rows.map((r) => r.id)).toEqual(["a"])
  const { drive, heave } = g.rows[0].cells
  expect(drive).toMatchObject({ shots: 6, made: 6, pps: 2, share: 0.5 })
  expect(drive!.lean).toBeCloseTo((2 - g.league.pps) / 2) // six shots lean halfway
  expect([heave!.pps, heave!.lean < 0]).toEqual([0, true])
  expect(drive!.plays).toHaveLength(6)
})

test("the steps start where the one before ended and finish at the total", () => {
  const s = waterfall({ shots: 1, passes: 0.5, turnovers: -2, boards: 0, defense: 1.5 })
  expect(s.map((x) => [x.from, x.to])).toEqual([[0, 1], [1, 1.5], [1.5, -0.5], [-0.5, -0.5], [-0.5, 1], [0, 1]])
  expect([bestAndWorst(s).best?.key, bestAndWorst(s).worst?.key]).toEqual(["defense", "turnovers"])
  expect(bestAndWorst(waterfall({ shots: 1, passes: 0, turnovers: 0, boards: 0, defense: 0 })).worst).toBeNull()
})

test("a panel waits until enough players have enough plays, and every other panel is always there", () => {
  const rows = (k: number) => Array.from({ length: ENOUGH_PLAYERS }, () => ({ situations: k, credit: { strips: k }, pointsOffTakeaways: { takeaways: k } }))
  for (const t of ["Second-Chance Points Allowed", "Points off Takeaways", "Forced Turnover Credit"]) {
    expect(enoughFilm(t, () => rows(ENOUGH_PLAYS))).toBe(true)
    expect(enoughFilm(t, () => rows(ENOUGH_PLAYS - 1))).toBe(false)
    expect(enoughFilm(t, () => rows(ENOUGH_PLAYS).slice(1))).toBe(false)
  }
  expect(enoughFilm("Beat Rate", () => [])).toBe(true)
})

const live = new URL("../../public/test-data.json", import.meta.url)
test.skipIf(!fs.existsSync(live))("live data: load is the classic panel's, the grid holds every shot, the steps end on Points added", async () => {
  const legacy = await import("@/lib/legacy")
  const core = await import("@/lib/legacy-core") as unknown as { computeDefensiveLoad: (id: string) => number | null; TABLE_PANELS: { title: string; rows: () => unknown[] }[] }
  const { DEFAULT_TOGGLES } = await import("@/lib/toggles")
  const state = JSON.parse(fs.readFileSync(live, "utf8")) as PooleanState
  legacy.syncLegacy(state, DEFAULT_TOGGLES)
  const rows = defenseLoad(state)
  expect(rows.length).toBeGreaterThan(3)
  for (const r of rows) expect(r.load).toBeCloseTo(core.computeDefensiveLoad(r.id)!)
  const g = shotGrid(state)
  for (const r of [g.league, ...g.rows]) expect(Object.values(r.cells).reduce((a, c) => a + c.shots, 0)).toBe(r.shots)
  for (const r of pointsAdded(state).rows) expect(waterfall(r.perGameParts).at(-1)!.to).toBeCloseTo(r.perGame)
  console.log(rows.map((r) => `${r.id} ${r.load.toFixed(2)} ${r.saved.toFixed(1)} ${r.shots}`), ["Second-Chance Points Allowed", "Points off Takeaways"].map((t) => enoughFilm(t, () => core.TABLE_PANELS.find((s) => s.title === t)!.rows())))
})
