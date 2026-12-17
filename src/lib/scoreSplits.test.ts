import { expect, test } from "vitest"
import { LATE, LEAN, MIN_SHOTS, MIN_SIDE, scoreSplits, situationsOf } from "@/lib/scoreSplits"
import type { PooleanState } from "@/lib/types"

type Ev = { id: string; scorerId: string; points: number; made: boolean; assistId: null; videoTime: number | null }
const game = (id: string, events: Ev[], target = 11, extra = {}) =>
  ({ id, date: "2026-08-01", teamA: ["a"], teamB: ["b"], scoringEvents: events, turnoverEvents: [], foulEvents: [], stealEvents: [], matchups: [], liveTarget: target, stats: ["a", "b"].map((p) => ({ playerId: p, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 })), winner: "A", ...extra }) as never
let n = 0
const ev = (p: string, points: number, made: boolean, videoTime: number | null = null): Ev => ({ id: `e${n++}`, scorerId: p, points, made, assistId: null, videoTime })

test("each shot gets the score before it, from the shooter's side, and late when either team is within LATE of the target", () => {
  expect(LATE).toBe(4)
  const evs = [ev("a", 2, true), ev("b", 2, false), ev("b", 3, true), ev("a", 2, true), ev("a", 1, true), ev("a", 2, true), ev("b", 2, true), ev("a", 2, true)]
  // Scores before each: 0-0 tied, 2-0 b behind, 2-0 b behind, 2-3 a behind, (free throw), 5-3 a ahead (7 >= 11-4 no: 5), 7-3 b behind and late, 7-5 a ahead and late
  const s = situationsOf(game("g", evs))
  expect(evs.map((e) => s.get(e.id))).toEqual([
    { lead: "tied", late: false },
    { lead: "behind", late: false },
    { lead: "behind", late: false },
    { lead: "behind", late: false },
    undefined, // free throws are not shots here
    { lead: "ahead", late: false },
    { lead: "behind", late: true },
    { lead: "ahead", late: true },
  ])
})

test("shots go in video-time order when every shot has one, and a game stopped short has no late", () => {
  const evs = [ev("a", 2, true, 20), ev("b", 2, true, 10)]
  const s = situationsOf(game("g", evs))
  expect(s.get(evs[1].id)).toEqual({ lead: "tied", late: false })
  expect(s.get(evs[0].id)).toEqual({ lead: "behind", late: false })
  const stopped = [ev("a", 3, true), ev("a", 3, true), ev("a", 3, true)]
  const t = situationsOf(game("g", stopped, 11, { stoppedEarly: true }))
  expect([...t.values()].some((x) => x.late)).toBe(false)
})

test("a player's points a shot in each situation against their own, leaned toward no difference, shown from MIN_SIDE shots", () => {
  expect(LEAN).toBe(8)
  expect(MIN_SHOTS).toBe(20)
  expect(MIN_SIDE).toBe(6)
  // a: makes every shot while tied or ahead, misses every one while behind. b only misses, so the score never moves for b.
  const evs: Ev[] = [ev("a", 2, true)] // tied
  for (let i = 0; i < 9; i++) evs.push(ev("a", 2, true)) // ahead: 2-0 .. 18-0
  const g1 = game("g1", evs, 50)
  const behind: Ev[] = [ev("b", 3, true)] // b leads 0-3
  for (let i = 0; i < 10; i++) behind.push(ev("a", 2, false)) // a behind
  for (let i = 0; i < 5; i++) behind.push(ev("b", 2, false))
  const g2 = game("g2", behind, 50)
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [g1, g2] } as unknown as PooleanState
  const r = scoreSplits(state)
  expect(r.rows.map((x) => x.id)).toEqual(["a"])
  const a = r.rows[0]
  expect(a.shots).toBe(20)
  expect(a.pps).toBeCloseTo(1) // 20 points on 20 shots
  expect(a.by.ahead).toMatchObject({ shots: 9, pps: 2 })
  expect(a.by.ahead!.lift).toBeCloseTo((9 / (9 + LEAN)) * (2 - 1))
  expect(a.by.behind).toMatchObject({ shots: 10, pps: 0 })
  expect(a.by.behind!.lift).toBeCloseTo((10 / (10 + LEAN)) * -1)
  expect(a.by.tied).toBeNull() // one shot, under MIN_SIDE
  expect(a.by.late).toBeNull()
  expect(r.league.ahead.shots).toBe(14) // a's 9 and b's 5 misses while leading 3-0
})
