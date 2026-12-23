import { expect, test } from "vitest"
import { defenseMap } from "@/lib/defenseMap"
import { labelSpots } from "@/lib/labelSpots"
import { leadOf, leadTracker } from "@/lib/leadTracker"
import { TRAITS } from "@/lib/nbaComps"
import { passMap } from "@/lib/passMap"
import type { Shape } from "@/lib/playerShape"
import { roleMap } from "@/lib/roleMap"
import { biggestMove, mixBoard, shotMix } from "@/lib/shotMix"
import { styleMap, styleWords } from "@/lib/styleMap"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Shot mix by time, where they get scored on, style map, scorer or creator, off a pass by spot, and the lead tracker (2026-12-23).

let n = 0
const shot = (scorerId: string, points: 1 | 2 | 3, more: Partial<ScoringEvent> = {}) => ({ id: `s${n++}`, scorerId, points, made: true, shotType: "catchAndShoot", ...more }) as ScoringEvent
const game = (events: ScoringEvent[], more: Partial<Game> = {}) =>
  ({ id: `g${n++}`, date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: events, stats: [], winner: "A", liveTarget: 12, ...more }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState

test("shot mix: stages go by the leading score before the shot against the target", () => {
  const evs = [shot("a", 2, { shotType: "drive" }), shot("a", 2), shot("b", 3, { made: false, shotType: "deepHeave" }), shot("a", 3), shot("a", 2, { dunk: true }), shot("b", 1), shot("a", 3)]
  const m = shotMix(stateOf([game(evs)]))
  // Before each shot the leader had 0, 2, 4, 4, 7, 9 (free throw), 9 of 12: two early, three middle, one late.
  expect(m.stage.map((s) => s.shots)).toEqual([2, 3, 1])
  expect(m.stage[0].kinds).toMatchObject({ drive: 1, catch: 1 })
  expect(m.stage[1].kinds).toMatchObject({ heave: 1, catch: 1, dunk: 1 })
  expect(m.stage[2]).toMatchObject({ threes: 1, points: 3 })
  expect(m.shots).toBe(6) // the free throw is not a shot here
  expect(m.night).toHaveLength(1)
  expect(m.trip.every((s) => s.shots === 0)).toBe(true) // no video times
  expect(shotMix(stateOf([game(evs)]), "b").shots).toBe(1)
})

test("shot mix: time on the ball from the video, second chances and the first trip left out", () => {
  const evs = [
    shot("a", 2, { videoTime: 10 }), // first trip: nobody knows when it started
    shot("b", 2, { videoTime: 14, made: false, rebounderId: "d" }), // 4 s
    shot("d", 2, { videoTime: 20 }), // second chance
    shot("a", 3, { videoTime: 30, shotType: "drive" }), // 10 s
    shot("b", 2, { videoTime: 50 }), // 20 s
  ]
  const m = shotMix(stateOf([game(evs)]))
  expect(m.trip.map((s) => s.shots)).toEqual([1, 1, 1])
  expect(m.trip[1].kinds.drive).toBe(1)
})

test("shot mix: players need 20 shots, and the biggest move is the kind that changed most", () => {
  const evs = Array.from({ length: 10 }, () => shot("a", 2, { made: false, shotType: "drive" })).concat(shot("c", 3), shot("c", 3), shot("c", 3), Array.from({ length: 10 }, () => shot("a", 3, { made: false })))
  const b = mixBoard(stateOf([game(evs)]))
  expect(b.players.map((p) => p.id)).toEqual(["a"])
  const mv = biggestMove(b.players[0].mix.stage)!
  expect([mv.from.key, mv.to.key]).toEqual(["early", "late"])
  expect(["drive", "catch"]).toContain(mv.kind)
  expect(biggestMove([])).toBeNull()
})

test("defense map: allowed points by zone, a double team split between the two", () => {
  const at = { shotLocation: { x: 50, y: 10 }, contestLevel: "medium" as const }
  const evs = Array.from({ length: 10 }, (_, i) => shot("a", 2, { ...at, defenderIds: ["b"], made: i < 2 })).concat(Array.from({ length: 6 }, () => shot("c", 2, { ...at, defenderIds: ["b", "d"] })))
  const m = defenseMap(stateOf([game(evs)]))
  const b = m.rows.find((r) => r.id === "b")!
  expect(b.shots).toBe(13)
  expect(b.perShot).toBeCloseTo((4 + 6) / 13)
  expect(m.league.close).toMatchObject({ shots: 16, perShot: 1 })
  expect(b.zones.close!.vsLeague).toBeLessThan(0) // fewer than the league, leaned toward it
  expect(b.zones.close!.vsLeague).toBeGreaterThan(10 / 13 - 1)
  expect(m.rows.some((r) => r.id === "d")).toBe(false) // 3 shots guarded, under 8
})

test("pass map: makes only, split by whether a teammate set them up", () => {
  const at = { shotLocation: { x: 20, y: 80 } }
  const m = passMap(stateOf([game([shot("a", 3, { ...at, assistId: "c" }), shot("a", 3, at), shot("b", 3, at), shot("a", 3, { ...at, made: false }), shot("a", 3)])]))
  expect(m.dots).toHaveLength(3)
  expect(m.zones).toEqual([{ zone: "3-left", makes: 3, passed: 1 }])
  expect(passMap(stateOf([game([shot("a", 3, { ...at, assistId: "c" }), shot("b", 3, at)])]), "a").passed).toBe(1)
})

test("scorer or creator: shots and assists a game, roles from the middle", () => {
  const evs = () => [shot("a", 2), shot("a", 2, { assistId: "c" }), shot("a", 2, { made: false, assistId: "c" }), shot("b", 2, { assistId: "d" }), shot("b", 2)]
  const m = roleMap(stateOf([game(evs()), game(evs()), game(evs())]))
  const by = new Map(m.rows.map((r) => [r.id, r]))
  expect(by.get("a")!.role).toBe("scorer")
  expect(by.get("c")).toMatchObject({ role: "creator", shots: 0 })
  expect(by.get("a")!.shots / by.get("b")!.shots).toBeCloseTo(1.5)
  expect(by.get("c")!.assists).toBeCloseTo(by.get("d")!.assists) // a missed shot is no assist
  expect(roleMap(stateOf([game(evs())])).rows).toEqual([])
})

test("lead tracker: margins, lead changes and the hole the winners came back from", () => {
  const evs = [shot("b", 3), shot("b", 2, { made: false }), shot("a", 2), shot("a", 2), shot("b", 2), shot("a", 3)]
  expect(leadOf(game(evs))).toMatchObject({ margins: [0, -3, -1, 1, -1, 2], a: 7, b: 5, bestA: 2, bestB: 3, changes: 3, hole: 3 })
  expect(leadOf(game(evs, { stoppedEarly: true }))).toBeNull()
  expect(leadTracker(stateOf([game(evs), game(evs, { date: "2031-07-08" })])).map((l) => l.date)).toEqual(["2031-07-08", "2031-07-01"])
})

test("style map: alike players sit together, the same way every time", () => {
  const shape = (v: number[]) => Object.fromEntries(TRAITS.map((t, i) => [t, v[i] ?? 0])) as Shape
  const shapes = new Map([["a", shape([1, 0.8])], ["b", shape([0.9, 0.8])], ["c", shape([-1, 0.5])], ["d", shape([0.3, -0.6])]])
  const m = styleMap(shapes)!
  const at = new Map(m.dots.map((d) => [d.id, d]))
  const gap = (x: string, y: string) => Math.hypot(at.get(x)!.x - at.get(y)!.x, at.get(x)!.y - at.get(y)!.y)
  expect(gap("a", "b")).toBeLessThan(gap("a", "c"))
  expect(gap("a", "b")).toBeLessThan(gap("a", "d"))
  expect(m.kept).toBeCloseTo(1) // only two traits vary, so a flat picture loses nothing
  expect(m.axes.x.plus[0]).toBe("scoring")
  expect(styleMap(new Map([...shapes].reverse()))).toEqual(m)
  expect(styleWords(shapes)).toEqual({ pair: ["a", "b"], loner: "c" })
  expect(styleMap(new Map([...shapes].slice(0, 3)))).toBeNull()
})

test("label spots: a name moves aside rather than over the next dot", () => {
  const [a, b] = labelSpots([{ x: 50, y: 50, r: 6, text: "Adam" }, { x: 68, y: 50, r: 6, text: "Ben" }], 200, 100)
  expect(a.anchor).toBe("end")
  expect(b.anchor).toBe("start")
})
