import { expect, test } from "vitest"
import { bounceBack } from "@/lib/bounceBack"
import { glanceOf } from "@/lib/nightGlance"
import { passWeb } from "@/lib/passWeb"
import { summerCalendar } from "@/lib/summerCalendar"
import { flowGraph, orderedActions, tripFlow } from "@/lib/tripFlow"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

let n = 0
const shot = (scorerId: string, t: number, made: boolean, more: Partial<ScoringEvent> = {}): ScoringEvent => ({ id: `s${n++}`, scorerId, points: 2, made, videoTime: t, ...more }) as ScoringEvent
const game = (id: string, events: ScoringEvent[], tovs: { id: string; playerId: string; videoTime: number; missEventId?: string }[] = [], more: Partial<Game> = {}) =>
  ({ id, date: "2026-08-01", teamA: ["a", "c"], teamB: ["b", "d"], stats: [], foulEvents: [], stealEvents: [], winner: "A", scoringEvents: events, turnoverEvents: tovs, ...more }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState

test("trip flow: every trip from its first ending, a kept miss followed to whether the trip scored", () => {
  const g = game("f1", [
    shot("a", 1, true), // trip 1: made 2
    shot("b", 5, false, { rebounderId: "d" }), // trip 2: kept
    shot("d", 7, false, { rebounderId: "d" }), // still trip 2, kept again
    shot("b", 9, true, { points: 3 } as Partial<ScoringEvent>), // trip 2 scores 3 after the kept misses
    shot("a", 12, false, { rebounderId: "b" }), // trip 3: defense's ball
    shot("b", 15, false, { points: 3, rebounderId: "c" } as Partial<ScoringEvent>), // trip 4: a 3 the defense got
  ], [{ id: "t1", playerId: "a", videoTime: 20 }, { id: "t2", playerId: "b", videoTime: 25, missEventId: "x" }])
  expect(orderedActions(g).map((a) => a.by)).toEqual(["a", "b", "d", "b", "a", "b", "a"])
  const f = tripFlow(stateOf([g]))
  expect(f.trips).toBe(5)
  expect(f.starts).toEqual({ two: 3, three: 1, tov: 1 })
  expect(f.ends.two).toEqual({ made: 1, out: 0, lost: 1, kept: 1 })
  expect(f.ends.three).toEqual({ made: 0, out: 0, lost: 1, kept: 0 })
  expect(f.after).toEqual({ scored: 1, lost: 0, points: 3 })
  expect(f.points).toBe(5)
  // b ended two trips first; the kept miss's 3 counts for b's trip.
  const fb = tripFlow(stateOf([g]), "b")
  expect([fb.trips, fb.after.scored, fb.points]).toEqual([2, 1, 3])
  // The chart's bands into each column add back to the column before.
  const { links } = flowGraph(f)
  const into = (k: string) => links.filter((l) => l.to === k).reduce((s, l) => s + l.value, 0)
  const outOf = (k: string) => links.filter((l) => l.from === k).reduce((s, l) => s + l.value, 0)
  expect(outOf("trips")).toBe(f.trips)
  expect(into("made") + into("kept") + into("lost") + into("out")).toBe(f.starts.two + f.starts.three)
  expect(outOf("kept")).toBe(into("kept"))
})

test("passing web: a line from passer to scorer for each assisted make on the same team", () => {
  const g = game("p1", [
    shot("a", 1, true, { assistId: "c" }),
    shot("a", 2, true, { assistId: "c" }),
    shot("c", 3, true, { assistId: "a" }),
    shot("b", 4, true, { assistId: "a" }), // a passer on the other team is not an assist
    shot("d", 5, false, { assistId: "b" }), // a miss is not
  ])
  const w = passWeb(stateOf([g]))
  expect(w.edges).toEqual([{ from: "c", to: "a", n: 2 }, { from: "a", to: "c", n: 1 }])
  expect([w.assisted, w.made]).toEqual([3, 4])
  expect(w.nodes.find((x) => x.id === "a")).toEqual({ id: "a", assists: 1, received: 2 })
})

test("bounce-back: the player's own next play after a miss or a turnover", () => {
  const evs: ScoringEvent[] = []
  // a misses then makes, eight times; b misses twice in a row eight times.
  for (let i = 0; i < 8; i++) {
    evs.push(shot("a", i * 10, false, { rebounderId: "b" }), shot("a", i * 10 + 1, true))
    evs.push(shot("b", i * 10 + 2, false, { rebounderId: "a" }), shot("b", i * 10 + 3, false, { rebounderId: "a" }))
  }
  const r = bounceBack(stateOf([game("b1", evs)]))
  const a = r.rows.find((x) => x.id === "a")!
  const b = r.rows.find((x) => x.id === "b")!
  expect(a.stackRate).toBeLessThan(0.2)
  expect(a.afterPps).toBeGreaterThan(a.pps)
  expect(b.stackRate).toBe(1)
  expect(r.rows[0].id).toBe("a")
})

test("summer calendar: every league night of the year, the record and missed nights", () => {
  const box = (id: string, pts: number) => ({ playerId: id, pts })
  const g1 = game("c1", [shot("a", 1, true)], [], { date: "2031-07-02", winner: "A", stats: [box("a", 2)] } as Partial<Game>)
  const g2 = game("c2", [shot("b", 1, true)], [], { date: "2031-07-02", winner: "B", stats: [box("b", 2)] } as Partial<Game>)
  const g3 = game("c3", [shot("b", 1, true)], [], { date: "2031-08-09", teamA: ["b"], teamB: ["d"], winner: "A", stats: [box("b", 2)] } as Partial<Game>)
  const cal = summerCalendar(stateOf([g1, g2, g3]), "a", undefined, [])!
  expect(cal.year).toBe("2031")
  expect(cal.months.map((m) => m.month)).toEqual(["2031-07", "2031-08"])
  expect(cal.months[0].nights[0]).toMatchObject({ played: true, w: 1, l: 1 })
  expect(cal.months[1].nights[0]).toMatchObject({ played: false })
  expect([cal.played, cal.nights, cal.w, cal.l]).toEqual([1, 2, 1, 1])
})

test("night at a glance needs a few baskets and finds a comeback", () => {
  const evs = [shot("b", 1, true), shot("b", 2, true), shot("b", 3, true), shot("a", 4, true), shot("a", 5, true), shot("a", 6, true), shot("a", 7, true)]
  const g = game("n1", evs, [], { target: 8 } as Partial<Game>)
  const s = stateOf([g])
  const gl = glanceOf(s, g)!
  expect(gl.points.length).toBe(evs.length + 1)
  expect([gl.a, gl.b]).toEqual([8, 6])
  expect(gl.changes).toBe(1)
  expect(glanceOf(s, game("n2", evs.slice(0, 3)))).toBeNull()
})
