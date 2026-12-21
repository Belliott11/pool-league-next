import { expect, test } from "vitest"
import { BREAK, gameTrips, kindOf, LONG, QUICK, tripPace } from "@/lib/tripPace"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

let n = 0
const shot = (scorerId: string, t: number, made: boolean, more: Partial<ScoringEvent> = {}): ScoringEvent => ({ id: `s${n++}`, scorerId, points: 2, made, videoTime: t, ...more }) as ScoringEvent

test("each shot gets the seconds since its team got the ball; second chances, the first trip and breaks are left out", () => {
  expect([kindOf(QUICK - 1), kindOf(QUICK), kindOf(LONG - 1), kindOf(LONG)]).toEqual(["quick", "middle", "middle", "long"])
  const g = {
    id: "g", date: "2026-08-01", teamA: ["a"], teamB: ["b"], stats: [], foulEvents: [], stealEvents: [], winner: "A",
    scoringEvents: [
      shot("a", 10, true), // first trip: nobody had the ball before, left out
      shot("b", 13, false, { rebounderId: "b" }), // b got it at 10: 3 s, quick; b keeps it
      shot("b", 15, true), // second chance: left out
      shot("a", 35, false, { rebounderId: "b" }), // a got it at 15: 20 s, long; b gets it, a gave it back
      shot("b", 37, true), // b got it at 35: 2 s, quick, and a quick answer to a's miss
      shot("a", 37 + BREAK + 5, true), // after a break: left out
    ],
    turnoverEvents: [],
  } as unknown as Game
  const t = gameTrips(g)
  expect(t.shots.map((s) => [s.e.scorerId, s.kind, s.secs])).toEqual([["b", "quick", 3], ["a", "long", 20], ["b", "quick", 2]])
  expect(t.ends).toEqual([{ by: "a", quick: 2 }])
})

test("a live-ball turnover ends a trip and starts the other team's", () => {
  const g = {
    id: "g2", date: "2026-08-01", teamA: ["a"], teamB: ["b"], stats: [], foulEvents: [], stealEvents: [], winner: "A",
    scoringEvents: [shot("a", 0, true), shot("a", 20, true)],
    turnoverEvents: [{ id: "t", playerId: "b", videoTime: 12 }],
  } as unknown as Game
  const t = gameTrips(g)
  // b got the ball at 0 and lost it at 12; a got it at 12 and scored at 20: 8 s.
  expect(t.shots.map((s) => [s.kind, s.secs])).toEqual([["middle", 8]])
  expect(t.ends).toEqual([{ by: "b", quick: 0 }])
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [g] } as unknown as PooleanState
  expect(tripPace(state).league.buckets.middle).toEqual({ shots: 1, points: 2, pps: 2 })
})
