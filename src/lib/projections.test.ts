import { expect, test } from "vitest"
import { projectSeason } from "@/lib/projections"
import type { PooleanState } from "@/lib/types"

const ev = (id: string, scorerId: string, points: 2 | 3 = 2) => ({ id, scorerId, points, made: true })
const game = (id: string, date: string, events: object[]) => ({
  id, date, teamA: ["a", "c"], teamB: ["b", "d"], winner: "A", scoringEvents: events, turnoverEvents: [], stealEvents: [], foulEvents: [],
  stats: ["a", "b", "c", "d"].map((playerId) => ({ playerId, points: 2, assists: 0, rebounds: 1, steals: 0, blocks: 0, turnovers: 0 })),
})
const state = {
  players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })),
  games: [1, 2, 3, 4, 5, 6, 7].map((n) => game(`g${n}`, `2026-07-0${n}`, [ev(`${n}1`, "a"), ev(`${n}2`, "b", 3), ev(`${n}3`, "c"), ev(`${n}4`, "d")])),
} as unknown as PooleanState

test("the season projection is run once per copy of the league data", () => {
  expect(projectSeason(state)).toBe(projectSeason(state))
  expect(projectSeason(state, 10)).not.toBe(projectSeason(state))
})

test("leaving out the sample ballots changes nothing else", () => {
  const full = projectSeason(state)
  const quick = projectSeason(state, 20, 2000, { votes: false })
  expect(quick.milestones).toEqual(full.milestones)
  expect(quick.mvp.map(({ vote: _, ...p }) => p)).toEqual(full.mvp.map(({ vote: _, ...p }) => p))
})

test("the fixture has players to project", () => {
  expect(projectSeason(state).mvp.length).toBeGreaterThan(0)
})
