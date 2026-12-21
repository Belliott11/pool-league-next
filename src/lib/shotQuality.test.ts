import { expect, test } from "vitest"
import { CLOSE, LEAN, MIN_SHOTS, shotQuality, shotValue } from "@/lib/shotQuality"
import type { PooleanState } from "@/lib/types"

type Ev = { id: string; scorerId: string; points: number; made: boolean; assistId: null; contestLevel: string | null; shotLocation: { x: number; y: number } | null; shotType?: string | null; videoTime: null }
const game = (id: string, events: Ev[]) =>
  ({ id, date: "2026-08-01", teamA: ["a"], teamB: ["b"], scoringEvents: events, turnoverEvents: [], foulEvents: [], stealEvents: [], matchups: [], stats: ["a", "b"].map((p) => ({ playerId: p, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 })), winner: "A" }) as never
const near = { x: 50, y: 10 }
const far = { x: 50, y: 60 }

test("a shot's expected value comes from its kind: 2 or 3, close or far, and how it was guarded, each leaned on the wider kind", () => {
  const evs: Ev[] = []
  let i = 0
  const add = (p: string, pts: number, made: boolean, lvl: string | null, loc: Ev["shotLocation"], n: number, shotType: string | null = null) => { for (let k = 0; k < n; k++) evs.push({ id: `e${i++}`, scorerId: p, points: pts, made, assistId: null, contestLevel: lvl, shotLocation: loc, shotType, videoTime: null }) }
  add("a", 2, true, "none", near, 10) // open layups: all in
  add("b", 2, false, "heavy", far, 10) // guarded long 2s: all out
  add("a", 3, true, "none", far, 2); add("b", 3, false, "none", far, 2)
  add("a", 1, true, "none", null, 5) // free throws are not shots here
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [game("g1", evs)] } as unknown as PooleanState
  const q = shotQuality(state)
  // League: 2s went 20 points on 20 shots (1.0), 3s 6 on 4 (1.5).
  expect(q.league).toEqual({ shots: 24, points: 26, pps: 26 / 24 })
  // An open close 2: the close band leans on 2s (1.0) by LEAN, the cell leans on the band by LEAN.
  const band = (20 + LEAN * 1) / (10 + LEAN)
  const cell = (20 + LEAN * band) / (10 + LEAN)
  expect(shotValue(q, { points: 2, contestLevel: "none", shotLocation: near })).toBeCloseTo(cell)
  // A dunk counts as close wherever it was marked.
  expect(shotValue(q, { points: 2, contestLevel: "none", shotLocation: far, shotType: "dunk" })).toBeCloseTo(cell)
  expect(CLOSE).toBe(30)
})

test("each player's points a game split into shot choice and shot making, which add back to points over the league's average shot", () => {
  const evs: Ev[] = []
  let i = 0
  const add = (p: string, pts: number, made: boolean, lvl: string | null, loc: Ev["shotLocation"], n: number) => { for (let k = 0; k < n; k++) evs.push({ id: `e${i++}`, scorerId: p, points: pts, made, assistId: null, contestLevel: lvl, shotLocation: loc, videoTime: null }) }
  add("a", 2, true, "none", near, 14); add("a", 2, false, "none", near, 6)
  add("b", 2, true, "heavy", far, 4); add("b", 2, false, "heavy", far, 16)
  add("c", 2, true, "none", near, 3) // under MIN_SHOTS: not listed
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], games: [game("g1", evs), game("g2", [])] } as unknown as PooleanState
  const q = shotQuality(state)
  expect(MIN_SHOTS).toBe(20)
  expect(q.rows.map((r) => r.id)).toEqual(["a", "b"])
  for (const r of q.rows) {
    expect(r.choice + r.making).toBeCloseTo((r.points - r.shots * q.league.pps) / r.games)
    expect(r.xpps).toBeGreaterThan(0)
  }
  const a = q.rows[0], b = q.rows[1]
  expect(a.choice).toBeGreaterThan(0) // open layups are good shots
  expect(b.choice).toBeLessThan(0) // guarded long 2s are not
  expect(a.pps).toBeCloseTo(28 / 20)
})

test("shot choice by night: the first half of a player's nights against the second, the middle night of an odd count in neither", async () => {
  const { MIN_HALF } = await import("@/lib/shotQuality")
  const mk = (id: string, date: string, loc: Ev["shotLocation"], k: number) =>
    ({ ...(game(id, Array.from({ length: k }, (_, j) => ({ id: `${id}e${j}`, scorerId: "a", points: 2, made: j % 2 === 0, assistId: null, contestLevel: "none", shotLocation: loc, videoTime: null }))) as object), date }) as never
  const games = [mk("n1", "2026-08-01", far, MIN_HALF), mk("n2", "2026-08-02", near, 5), mk("n3", "2026-08-03", near, MIN_HALF + 12)]
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], games } as unknown as PooleanState
  const r = shotQuality(state).rows.find((x) => x.id === "a")!
  expect(r.early).toMatchObject({ nights: 1, shots: MIN_HALF })
  expect(r.late).toMatchObject({ nights: 1, shots: MIN_HALF + 12 })
  // Close 2s are worth more than far ones here, so the later shots were better looks.
  expect(r.late!.xpps).toBeGreaterThan(r.early!.xpps)
})
