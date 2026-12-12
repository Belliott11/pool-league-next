import { expect, test } from "vitest"
import { guardedShooting, LEAN, MIN_SIDE } from "@/lib/guardedShooting"
import type { PooleanState } from "@/lib/types"

const ev = (id: string, scorerId: string, points: number, made: boolean, contestLevel: string | null) => ({ id, scorerId, points, made, assistId: null, contestLevel, videoTime: null })
const game = (id: string, events: ReturnType<typeof ev>[]) =>
  ({ id, date: "2026-08-01", teamA: ["a"], teamB: ["b"], scoringEvents: events, turnoverEvents: [], foulEvents: [], stealEvents: [], matchups: [], stats: ["a", "b"].map((p) => ({ playerId: p, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 })), winner: "A" }) as never

test("each player's points a shot open and guarded, untagged shots and free throws left out, ranked by guarded leaned on the league", () => {
  const evs: ReturnType<typeof ev>[] = []
  let i = 0
  const add = (p: string, pts: number, made: boolean, lvl: string | null, n: number) => { for (let k = 0; k < n; k++) evs.push(ev(`e${i++}`, p, pts, made, lvl)) }
  add("a", 2, true, "none", 3); add("a", 2, false, "light", 2); add("a", 3, true, "beat", 1) // open: 9 points on 6
  add("a", 2, false, "heavy", 5); add("a", 2, true, "medium", 1) // guarded: 2 on 6
  add("b", 2, true, "none", 5) // open: 10 on 5
  add("b", 3, true, "heavy", 3); add("b", 2, false, "medium", 3) // guarded: 9 on 6
  add("a", 2, true, null, 4); add("a", 1, true, "none", 4) // untagged and free throws: left out
  add("c", 2, true, "none", 9) // never guarded: not listed
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], games: [game("g1", evs)] } as unknown as PooleanState
  const g = guardedShooting(state)
  expect(MIN_SIDE).toBe(5)
  expect(g.rows.map((r) => r.id)).toEqual(["b", "a"])
  const a = g.rows.find((r) => r.id === "a")!
  expect(a.open).toEqual({ shots: 6, points: 9, pps: 1.5 })
  expect(a.guarded.pps).toBeCloseTo(2 / 6)
  expect(a.change).toBeCloseTo(2 / 6 - 1.5)
  expect(g.league.guarded).toEqual({ shots: 12, points: 11, pps: 11 / 12 })
  expect(a.leaned).toBeCloseTo((2 + LEAN * (11 / 12)) / (6 + LEAN))
  expect(a.thin).toBe(true)
})
