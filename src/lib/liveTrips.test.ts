import { describe, expect, it } from "vitest"
import { adoptScorekeeperScores, finishLive, liveWinProbability } from "@/lib/live"
import { winProbabilityWithBall } from "@/lib/liveBall"
import { addEmptyTrip, liveOdds, liveOddsHistory, setLiveRates, tripsInOrder, undoLast } from "@/lib/liveTrips"
import type { Game, PooleanState } from "@/lib/types"

const rates = { p: 0.45, share3: 0.2 }
const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }
const game = (over: Partial<Game> = {}): Game =>
  ({ ...base, id: "g", date: "2027-06-01", teamA: ["a1", "a2"], teamB: ["b1", "b2"], liveInProgress: true, liveTarget: 21, liveScores: [], ...over }) as unknown as Game
const state = (g: Game): PooleanState => ({ players: [], games: [g] }) as unknown as PooleanState

describe("live trips: misses and turnovers on the live screens", () => {
  setLiveRates(rates)

  it("puts baskets and empty trips in the order they were tapped, friends' ones too", () => {
    const g = game({
      liveScores: [{ pid: "a1", points: 2, at: 100 }, { pid: "b1", points: 3, at: 300 }],
      liveEmpty: [{ team: "B", kind: "miss", at: 200 }],
      scorekeeperEmpty: [{ team: "A", kind: "turnover", at: 400 }],
    })
    expect(tripsInOrder(g)).toEqual([
      { side: "A", points: 2 },
      { side: "B", points: 0 },
      { side: "B", points: 3 },
      { side: "A", points: 0 },
    ])
  })

  it("keeps the score-only odds until an empty trip is tapped", () => {
    const g = game({ liveScores: [{ pid: "a1", points: 2, at: 100 }] })
    expect(liveOdds(g).pA).toBe(liveWinProbability(g).pA)
    expect(liveOdds(g).withBall).toBe(false)
  })

  it("then races by trips with the ball: the other team has it after each trip", () => {
    const g = game({ liveScores: [{ pid: "a1", points: 2, at: 100 }], liveEmpty: [{ team: "B", kind: "miss", at: 200 }] })
    const o = liveOdds(g)
    expect(o.withBall).toBe(true)
    expect(o.ball).toBe("A")
    const pre = liveWinProbability(g).pregameA
    expect(o.pA).toBe(winProbabilityWithBall(2, 0, 21, pre, "A", rates, { tripsA: 1, scoredA: 1, tripsB: 1, scoredB: 0 }))
    expect(liveOddsHistory(g)).toHaveLength(3) // the tip and after each trip
  })

  it("undo takes back the newest tap, basket or empty trip", () => {
    let s = state(game({ liveScores: [{ pid: "a1", points: 2, at: 100 }] }))
    s = addEmptyTrip(s, "g", "B", "turnover", 200)
    expect(s.games[0].liveEmpty).toEqual([{ team: "B", kind: "turnover", at: 200 }])
    s = undoLast(s, "g")
    expect(s.games[0].liveEmpty).toEqual([])
    expect(s.games[0].liveScores).toHaveLength(1)
    s = undoLast(s, "g")
    expect(s.games[0].liveScores).toHaveLength(0)
  })

  it("keeps friends' empty trips when the editor's copy takes their baskets, and folds them in at the end", () => {
    const local = state(game({ liveEmpty: [{ team: "A", kind: "miss", at: 50 }] }))
    const remote = state(game({ scorekeeperEmpty: [{ team: "B", kind: "miss", at: 60 }] }))
    const merged = adoptScorekeeperScores(local, remote)
    expect(merged.games[0].scorekeeperEmpty).toEqual([{ team: "B", kind: "miss", at: 60 }])
    const done = finishLive(merged, "g").games[0]
    expect(done.liveEmpty).toEqual([{ team: "A", kind: "miss", at: 50 }, { team: "B", kind: "miss", at: 60 }])
    expect(done.scorekeeperEmpty).toBeUndefined()
  })
})
