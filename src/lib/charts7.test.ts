import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { deservedScore } from "@/lib/deservedScore"
import { distanceGrid } from "@/lib/distanceGrid"
import { ENOUGH_NIGHTS, enoughFilm } from "@/lib/enoughFilm"
import { curveEnds, rimDistance, shotCurve, whereOf } from "@/lib/shotCurve"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// The charts added on 2026-12-31: deserved score, what a shot is worth by distance, shot distance for and against, and more panels waiting for film.

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

let n = 0
const at = (y: number, x = 50) => ({ x, y })
const shot = (scorerId: string, points: 2 | 3, y: number, made = true, more: Partial<ScoringEvent> = {}) => ({ id: `s${n++}`, scorerId, points, made, shotLocation: at(y), ...more }) as ScoringEvent
const times = <T,>(k: number, f: (i: number) => T) => Array.from({ length: k }, (_, i) => f(i))
const game = (events: ScoringEvent[], more: Partial<Game> = {}) =>
  ({ id: `g${n++}`, date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: events, stats: [], winner: "A", liveTarget: 12, ...more }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState

test("deserved score: a shot is worth the league's rate for it, and the better shots can lose", () => {
  // Close 2s go in 8 of 10 (1.6 each), deep 3s 2 of 10 (0.6 each).
  const rates = game([...times(10, (i) => shot("a", 2, 10, i < 8)), ...times(10, (i) => shot("b", 3, 90, i < 2))])
  const g = game([shot("b", 3, 90), ...times(4, () => shot("a", 2, 10, false)), shot("b", 3, 90), shot("a", 2, 10)])
  const s = stateOf([rates, g])
  const d = deservedScore(s, g)!
  const close = (8 + 1) / 15 * 2, deep = (2 + 2) / 12 * 3 // both games are in the yardstick
  expect([d.a, d.b, d.verdict]).toEqual([2, 6, "stolen"])
  expect(d.xa).toBeCloseTo(5 * close)
  expect(d.xb).toBeCloseTo(2 * deep)
  expect(d.steps[1]).toMatchObject({ a: 0, b: 3, made: false, side: "A" })
  expect(d.players.map((p) => p.id)).toEqual(["b", "a"])
  expect(d.players.reduce((t, p) => t + p.worth, 0)).toBeCloseTo(d.xa + d.xb)
  expect(deservedScore(s, { ...g, stoppedEarly: true })).toBeNull()
  expect(deservedScore(s, undefined)).toBeNull()
})

test("deserved score goes in video order when every shot has a time", () => {
  const g = game([shot("a", 2, 10, true, { videoTime: 30 }), ...times(6, (i) => shot("b", 2, 10, false, { videoTime: 10 + i }))])
  expect(deservedScore(stateOf([g]), g)!.steps.at(-1)!.by).toBe("a")
})

test("a 2 and a 3 never share a step, and sideways counts half", () => {
  expect(rimDistance({ x: 90, y: 15 })).toBe(25)
  // A 2 from the corner measures past the line, a 3 from right behind it short of the next step: each stays on its own side.
  const evs = [...times(20, (i) => shot("a", 2, 59, i % 2 === 0, { shotLocation: at(59, 5) })), ...times(20, (i) => shot("b", 3, 61, i % 4 === 0)), ...times(6, () => shot("a", 2, 5)), ...times(3, () => shot("a", 2, 30))]
  const c = shotCurve(stateOf([game(evs)]))!
  expect(c.bins.map((b) => [b.from, b.to, b.points, b.shots])).toEqual([[0, 12, 2, 6], [48, 60, 2, 20], [60, 72, 3, 20]]) // three from 30 are too few to show
  expect(c.bins[1].pps).toBe(1)
  expect(c.bins[0].pps).toBe(2)
  expect(c.bins[0].lo).toBeLessThan(2) // six for six is not a sure thing
  for (const b of c.bins) expect(b.lo <= b.pps && b.pps <= b.hi && b.hi <= b.points).toBe(true)
  expect([whereOf(curveEnds(c)!.best), whereOf(curveEnds(c)!.least)]).toEqual(["just inside the line", "just past the line"]) // six at the rim are too few to say
  expect(shotCurve(stateOf([game(evs.slice(0, 30))]))).toBeNull()
})

test("shot distance: shares add up, and the color is against the league from the same spot", () => {
  const evs = [...times(10, () => shot("a", 2, 10)), ...times(10, () => shot("b", 2, 10, false)), ...times(2, () => shot("a", 3, 90, false))]
  const g = distanceGrid(stateOf([game(evs)]))
  const a = g.rows.find((r) => r.id === "a")!
  expect(a.cells.close).toMatchObject({ shots: 10, pps: 2 })
  expect(a.cells.close!.lean).toBeCloseTo((20 + 6) / 16 - 1)
  expect(a.cells.close!.share + a.cells.deep!.share).toBeCloseTo(1)
  expect(Object.values(g.league.cells).map((c) => c.lean)).toEqual([0, 0])
})

test("shot distance against: only guarded shots, a double team half each", () => {
  const evs = [...times(8, () => shot("a", 2, 10, true, { defenderIds: ["b"] })), ...times(4, () => shot("a", 2, 10, false, { defenderIds: ["b", "d"] })), ...times(5, () => shot("a", 2, 10))]
  const g = distanceGrid(stateOf([game(evs)]), true)
  expect(g.league.shots).toBe(12)
  expect(g.rows.map((r) => [r.id, r.shots])).toEqual([["b", 10]]) // d has only two shots' worth
  expect(g.rows[0].cells.close!.pps).toBeCloseTo(1.6)
})

test("close games wait for players with three of them, a season line for four nights", () => {
  const rows = (gp: number) => times(4, () => ({ gp, attempts: 20 }))
  for (const t of ["Close-Game Shooting", "Close-Game Defense"]) expect([enoughFilm(t, () => rows(2)), enoughFilm(t, () => rows(3))]).toEqual([false, true])
  expect([enoughFilm("League TS% Over Time", () => times(ENOUGH_NIGHTS - 1, () => ({}))), enoughFilm("League TS% Over Time", () => times(ENOUGH_NIGHTS, () => ({})))]).toEqual([false, true])
})

const live = new URL("../../public/test-data.json", import.meta.url)
test.skipIf(!fs.existsSync(live))("live data: the score is the game's own, the curve holds every shot, the grid agrees with the shots", () => {
  const state = JSON.parse(fs.readFileSync(live, "utf8")) as PooleanState
  let seen = 0
  for (const g of state.games) {
    const d = deservedScore(state, g)
    if (!d) continue
    seen++
    expect(Math.sign(d.a - d.b)).toBe(g.winner === "A" ? 1 : -1)
    expect(d.players.reduce((t, p) => t + p.points, 0)).toBe(d.a + d.b)
    console.log(g.date, `${d.a}-${d.b}`, `${d.xa.toFixed(1)}-${d.xb.toFixed(1)}`, d.verdict)
  }
  expect(seen).toBeGreaterThan(4)
  const c = shotCurve(state)!
  console.log(c.bins.map((b) => `${b.from}: ${b.pps.toFixed(2)} [${b.lo.toFixed(2)} ${b.hi.toFixed(2)}] ${b.shots}`).join("\n"), c.average)
  for (const against of [false, true]) {
    const g = distanceGrid(state, against)
    expect(g.rows.length).toBeGreaterThan(3)
    console.log(against, [g.league, ...g.rows].map((r) => `${r.id} ${g.zones.map((z) => (r.cells[z] ? `${r.cells[z]!.pps.toFixed(1)}/${r.cells[z]!.shots}/${r.cells[z]!.lean.toFixed(2)}` : "-")).join(" ")}`).join("\n"))
  }
})
