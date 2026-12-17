import { describe, expect, it } from "vitest"
import { gameLengths, planNight, targetToFit } from "@/lib/nightPlan"
import type { Game, PooleanState } from "@/lib/types"

const g = (x: Partial<Game>): Game => ({ id: Math.random().toString(36), date: "2026-08-10", teamA: ["a"], teamB: ["b"], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [], stats: [], ...x }) as Game
// Three games to 20 in one recording, 10 minutes each, 2 minutes apart; one stopped early (left out).
const state = {
  players: [],
  games: [
    g({ masterVideoId: "m", videoStart: 0, videoEnd: 600, liveTarget: 20 }),
    g({ masterVideoId: "m", videoStart: 720, videoEnd: 1320, liveTarget: 20 }),
    g({ masterVideoId: "m", videoStart: 1440, videoEnd: 2040, liveTarget: 20 }),
    g({ masterVideoId: "m", videoStart: 2100, videoEnd: 2200, liveTarget: 20, stoppedEarly: true }),
  ],
} as unknown as PooleanState

describe("Night planner", () => {
  it("learns game lengths from the recordings, leaving out games stopped early", () => {
    expect(gameLengths(state).map((l) => Math.round(l.minutes))).toEqual([10, 10, 10])
  })
  it("prefers a live game's own start and end times", () => {
    const live = { ...state, games: [g({ startedAt: "2026-12-01T20:00:00Z", endedAt: "2026-12-01T20:15:00Z", liveTarget: 20 })] } as unknown as PooleanState
    expect(gameLengths(live).map((l) => l.minutes)).toEqual([15])
  })
  it("scales by the target and counts the break between games", () => {
    const p = planNight(state, 20, 60)!
    expect(Math.round(p.perGame)).toBe(10)
    expect(Math.round(p.gap)).toBe(2)
    expect(p.games).toBe(5) // 5 games and 4 breaks is 58 minutes
    expect(Math.round(planNight(state, 10, 60)!.perGame)).toBe(5)
  })
  it("picks the longest usual target that fits the games wanted", () => {
    expect(targetToFit(state, 5, 60)).toBe(16)
    expect(targetToFit(state, 1, 60)).toBe(21)
    expect(targetToFit(state, 40, 60)).toBeNull()
  })
  it("says nothing without any timed game", () => {
    expect(planNight({ players: [], games: [] } as unknown as PooleanState, 21, 60)).toBeNull()
  })
})
