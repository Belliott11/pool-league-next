import { expect, test } from "vitest"
import fs from "node:fs"
import { clock, heartbeatOf } from "@/lib/heartbeat"
import { hotCold, WINDOW } from "@/lib/hotCold"
import { netRating } from "@/lib/netRating"
import { defenseTable } from "@/lib/playerDefense"
import { rankBoard } from "@/lib/rankBoard"
import { LADDER, rankLadder } from "@/lib/rankLadder"
import { resultStrip } from "@/lib/resultStrip"
import { BIG, ridingOn } from "@/lib/ridingOn"
import { getGameStats, qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Hot and cold, the heartbeat of a game, every result, where everyone ranks, what was riding on it (2026-12-30).

let n = 0
const shot = (scorerId: string, points: 1 | 2 | 3, made = true, videoTime?: number) => ({ id: `s${n++}`, scorerId, points, made, videoTime }) as ScoringEvent
const game = (events: ScoringEvent[], more: Partial<Game> = {}) =>
  ({ id: `g${n++}`, date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: events, stats: [], winner: "A", liveTarget: 12, ...more }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState

test("hot and cold: the last ten shots, by video time and night, and the best and worst ten", () => {
  const cold = Array.from({ length: 10 }, (_, i) => shot("a", 2, false, 100 - i))
  const hot = Array.from({ length: 10 }, (_, i) => shot("a", 2, true, i))
  const r = hotCold(stateOf([game(hot, { date: "2031-07-08" }), game([...cold, shot("a", 1, true, 200)])])).rows[0]
  expect(r.shots.length).toBe(20) // a free throw is not a shot here
  expect(r.roll).toHaveLength(20 - WINDOW + 1)
  expect([r.roll[0], r.now, r.pps]).toEqual([0, 2, 1])
  expect(r.hot).toMatchObject({ from: 10, to: 19, pps: 2, made: 10, dates: ["2031-07-08", "2031-07-08"] })
  expect(r.cold).toMatchObject({ from: 0, pps: 0, made: 0 })
  expect(hotCold(stateOf([game(hot)])).rows).toEqual([])
})

test("heartbeat: breaks shortened, the longest dry spell and the busiest minute", () => {
  const evs = [shot("a", 2, true, 0), shot("b", 3, true, 10), shot("a", 2, true, 20), ...Array.from({ length: 8 }, (_, i) => shot("b", 2, false, 30 + i * 10)), shot("d", 2, true, 1100)]
  const h = heartbeatOf(game(evs))!
  expect([h.a, h.b, h.beats.length, h.length]).toEqual([4, 5, 12, 160]) // the 1,000 seconds before the last basket count as 60
  expect(h.dry).toEqual({ from: 20, to: 160, misses: 8 })
  expect(h.burst).toEqual({ from: 0, to: 20, baskets: 3 })
  expect(h.beats[1]).toMatchObject({ side: "B", kind: "three", t: 10 })
  expect(heartbeatOf(game([...evs, shot("a", 2)]))).toBeNull() // a shot with no time
  expect(heartbeatOf(game(evs, { stoppedEarly: true }))).toBeNull()
  expect([clock(95), clock(59.7), clock(5)]).toEqual(["1:35", "1:00", "0:05"])
})

test("every result: runs and the one still going", () => {
  const won = [true, true, false, true, true, true, false, false]
  const old = won.map((w, i) => ({ date: `2031-06-0${i + 1}`, n: i, a: ["a"], b: ["b"], w: w ? "A" : "B" })) as never
  const rows = resultStrip(stateOf([]), old)
  const a = rows.find((r) => r.id === "a")!
  expect([a.w, a.l, a.now]).toEqual([5, 3, -2])
  expect(a.best).toEqual({ from: 3, n: 3, start: "2031-06-04", end: "2031-06-06" })
  expect(a.worst).toMatchObject({ from: 6, n: 2 })
  expect(rows.find((r) => r.id === "b")!.now).toBe(2)
})

const live = "public/test-data.json"
test.skipIf(!fs.existsSync(live))("on the live league each agrees with the numbers it draws", async () => {
  const raw = JSON.parse(fs.readFileSync(live, "utf8"))
  const state = (raw.state ?? raw) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  const { setFilmedGames } = await import("@/lib/filters")
  setPaceGames(state.games)
  setFilmedGames(state.games.length)
  for (const r of hotCold(state).rows) {
    const games = qualifyingGamesForPlayer(state, r.id)
    expect(r.shots.reduce((s, x) => s + x.points, 0)).toBe(games.reduce((s, g) => s + getGameStats(g, r.id).pts - g.scoringEvents.filter((e) => e.points === 1 && e.made !== false && e.scorerId === r.id).length, 0))
  }
  const d = rankLadder(state)!
  for (const [i, s] of LADDER.entries()) {
    const board = s.key === "net"
      ? new Map(netRating(state, 3).rows.map((r) => [r.id, { value: r.net, qualified: true }]))
      : s.key === "saved" ? new Map(defenseTable(state).defenders.map((r) => [r.id, { value: r.adjusted10, qualified: r.shots >= 10 }]))
      : new Map(rankBoard(state, s.key, d.season).map((r) => [r.id, { value: r.value, qualified: r.qualified }]))
    const placed = d.rows.filter((r) => r.places[i] !== null).sort((a, b) => a.places[i]! - b.places[i]!)
    expect(placed[0].places[i]).toBe(1)
    for (const r of d.rows) expect(r.values[i]).toBe(board.get(r.id)?.qualified ? board.get(r.id)!.value : null)
  }
  for (const r of ridingOn(state)) {
    expect(r.big).toBe(r.plays.filter((k) => k.stake >= BIG).length)
    expect(r.top.stake).toBe(Math.max(...r.plays.map((k) => k.stake)))
    expect(r.plays.every((k) => k.stake >= 0 && k.stake <= 1)).toBe(true)
  }
})
