import { expect, test } from "vitest"
import { shotVolume, MIN_GAMES } from "@/lib/shotVolume"
import { perNormalGame } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

const ev = (id: string, scorerId: string, points: number, made = true) => ({ id, scorerId, points, made, assistId: null })
const game = (id: string, a: string[], b: string[], events: ReturnType<typeof ev>[]) =>
  ({ id, date: "2026-08-01", teamA: a, teamB: b, scoringEvents: events, turnoverEvents: [], foulEvents: [], reboundEvents: [], stealEvents: [], blockEvents: [], matchups: [], stats: [...a, ...b].map((p) => ({ playerId: p, pts: events.filter((e) => e.scorerId === p && e.made).reduce((n, e) => n + e.points, 0), oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 })), winner: "A" }) as never

test("points a game and true shooting, free throws counted, and the league lines split the players", () => {
  const evs = (g: string) => [ev(g + "1", "a", 2), ev(g + "2", "a", 3), ev(g + "3", "a", 2, false), ev(g + "4", "a", 1), ev(g + "5", "b", 2, false), ev(g + "6", "b", 2)]
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [game("g1", ["a"], ["b"], evs("g1")), game("g2", ["a"], ["b"], evs("g2"))] } as unknown as PooleanState
  const v = shotVolume(state)
  const a = v.rows.find((r) => r.id === "a")!
  expect(MIN_GAMES).toBe(2)
  expect(a.points).toBe(12) // 2 + 3 + a free throw, twice
  expect(a.perGame).toBeCloseTo(perNormalGame(12, state.games)) // per normal-length game
  expect(a.ts).toBeCloseTo(12 / (2 * (6 + 0.44 * 2)))
  const b = v.rows.find((r) => r.id === "b")!
  expect(b.ts).toBeCloseTo(4 / (2 * 4))
  expect(v.leagueTs).toBeCloseTo(16 / (2 * (10 + 0.44 * 2)))
  expect(v.corner(a)).toBe("busy-good")
  expect(v.corner(b)).toBe("quiet-less")
})
