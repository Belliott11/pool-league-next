import { expect, test } from "vitest"
import { gameDots } from "@/lib/gameDots"
import { pointShare } from "@/lib/pointShare"
import { biggestMoment, safeLead, scoreMap } from "@/lib/scoreMap"
import { computeLeaderboard } from "@/lib/stats"
import { takeaways } from "@/lib/takeaways"
import { turnout } from "@/lib/turnout"
import type { Game, PooleanState, ScoringEvent, TurnoverEvent } from "@/lib/types"

// Score map, who showed up, who took it from whom, who carried, and every game as a dot (2026-12-23).

let n = 0
const shot = (scorerId: string, points: 1 | 2 | 3, more: Partial<ScoringEvent> = {}) => ({ id: `s${n++}`, scorerId, points, made: true, ...more }) as ScoringEvent
const tov = (playerId: string, opponentId: string | null, more: Partial<TurnoverEvent> = {}) => ({ id: `t${n++}`, playerId, opponentId, ...more }) as TurnoverEvent
const game = (events: ScoringEvent[], more: Partial<Game> = {}) =>
  ({ id: `g${n++}`, date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: events, stats: [], winner: "A", liveTarget: 12, ...more }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState
const miss = (id: string) => shot(id, 2, { made: false })

test("score map: even at a tie, the two sides add to one, and real games are counted from both sides", () => {
  const evs = [shot("a", 2), shot("b", 3), shot("a", 2), shot("c", 3), shot("a", 3), shot("c", 2), ...Array.from({ length: 60 }, () => miss("a"))]
  const m = scoreMap(stateOf([game(evs)]))!
  expect(m.target).toBe(12)
  for (const [a, b] of [[0, 0], [5, 5], [11, 11]]) expect(m.cells[a][b].win).toBeCloseTo(0.5, 6)
  expect(m.cells[7][3].win + m.cells[3][7].win).toBeCloseTo(1, 6)
  expect(m.cells[7][3].win).toBeGreaterThan(m.cells[5][3].win)
  expect(m.cells[2][3]).toMatchObject({ seen: 1, won: 1 }) // the winners were down 2-3
  expect(m.cells[3][2]).toMatchObject({ seen: 1, won: 0 })
  expect(m.cells[0][0]).toMatchObject({ seen: 2, won: 1 })
  // At two short of the target each, the next 2 ends it.
  expect(m.cells[10][10].swing).toBeCloseTo(1, 6)
  expect(biggestMoment(m).swing).toBeCloseTo(1, 6)
  expect(safeLead(m, 2)!).toBeGreaterThan(2)
  expect(safeLead(m, 11)).toBeNull() // no lead left to have before the game ends
})

test("score map: hidden until the league has enough trips", () => {
  expect(scoreMap(stateOf([game([shot("a", 2)])]))).toBeNull()
})

test("who showed up: records by night, runs of nights, and a missed night is null", () => {
  const old = (date: string, a: string[], b: string[], w: "A" | "B") => ({ date, a, b, w, n: 1 }) as never
  const t = turnout(stateOf([]), undefined, [old("2030-07-01", ["a"], ["b"], "A"), old("2030-07-02", ["a"], ["c"], "B"), old("2030-07-03", ["a"], ["b"], "A"), old("2030-07-03", ["a"], ["b"], "B")])!
  expect(t.dates).toHaveLength(3)
  expect(t.rows[0]).toMatchObject({ id: "a", came: 3, w: 2, l: 2, run: 3 })
  expect(t.rows.find((r) => r.id === "b")).toMatchObject({ nights: [{ w: 0, l: 1 }, null, { w: 1, l: 1 }], came: 2, run: 1 })
  expect(t.there).toEqual([2, 2, 2])
  expect(t.games).toEqual([1, 1, 2])
})

test("takeaways: forced turnovers and blocks once each, never a miss out of bounds or a teammate", () => {
  const linked = tov("a", "b")
  const g = game([shot("a", 2, { made: false, blockerId: "d" }), shot("a", 2, { made: false, blockerId: "b", turnoverEventId: linked.id })], {
    turnoverEvents: [linked, tov("a", "b"), tov("b", null), tov("a", "b", { missEventId: "x" }), tov("a", "c")],
  })
  const t = takeaways(stateOf([g]))
  expect(t.flows).toEqual([{ from: "a", to: "b", n: 2, blocks: 0 }, { from: "a", to: "d", n: 1, blocks: 1 }])
  expect(t).toMatchObject({ total: 3, blocks: 1, unforced: 2 })
})

test("who carried: shares against an even split, by all their teams' points", () => {
  const g = () => game([shot("a", 3), shot("a", 3), shot("c", 2), shot("b", 3), shot("d", 3)])
  const p = pointShare(stateOf([g(), g(), g()]))
  expect(p.rows[0]).toMatchObject({ id: "a", games: 3, share: 0.75, even: 0.5, over: 0.25, led: 3 })
  expect(p.rows.find((r) => r.id === "b")).toMatchObject({ over: 0, led: 3 }) // ties shared
  for (const x of p.games) for (const s of x.sides) expect(s.parts.reduce((t, y) => t + y.share, 0)).toBeCloseTo(1, 9)
})

test("every game as a dot: averages match the leaderboard's on live data", async () => {
  const fs = await import("node:fs")
  if (!fs.existsSync("public/test-data.json")) return
  const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  setPaceGames(state.games)
  const d = gameDots(state, "twoWay")
  const board = computeLeaderboard(state)
  expect(d.rows.length).toBeGreaterThan(3)
  for (const r of d.rows) {
    const b = board.find((x) => x.player.id === r.id)!
    expect(r.avg).toBeCloseTo(b.twoWayPer25!, 6)
    expect(r.dots.filter((x) => !x.short).every((x) => x.value >= r.low && x.value <= r.high)).toBe(true)
    expect(r.dots.filter((x) => x.short).every((x) => state.games.find((g) => g.id === x.game)!.stoppedEarly)).toBe(true)
  }
})
