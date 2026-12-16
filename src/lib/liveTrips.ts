import { liveTargetOf, liveWinProbability, winProbabilityFrom } from "@/lib/live"
import { ballRates, winProbabilityWithBall, type BallRates, type Trips } from "@/lib/liveBall"
import type { EmptyTrip, Game, PooleanState } from "@/lib/types"

// The live odds once the live screens log trips that end without a basket ("Missed", "Turnover"). Baskets alone cannot say who has the
// ball or how often a team comes away empty, so until the first empty trip is tapped the live screens keep the score-only odds (live.ts).
// From then the odds race by trips with the ball (liveBall.ts), as replays of fully logged games do: the team that did not end the last
// trip has the ball, and each team's trips so far move its scoring rate. On replays of the logged games those odds scored better than the
// score-only ones (log loss 0.438 against 0.451, liveBall.test.ts).

let rates: BallRates | null = null
// The league's trip rates (ballRates(state)), set by App with every new copy of the league data.
export function setLiveRates(r: BallRates | null) {
  rates = r
}
const ratesFor = new WeakMap<PooleanState, BallRates>()
export function setLiveRatesFrom(state: PooleanState) {
  let r = ratesFor.get(state)
  if (!r) ratesFor.set(state, (r = ballRates(state)))
  rates = r
}

export interface Trip {
  side: "A" | "B"
  points: number // 0 for an empty trip
}

// Every basket and empty trip of a live game in the order they were tapped (the editor's and friends'). Baskets with no tap time keep
// their list order ahead of the timed taps.
export function tripsInOrder(game: Game): Trip[] {
  const side = (pid: string) => (game.teamA.includes(pid) ? "A" : game.teamB.includes(pid) ? "B" : null)
  const all: { side: "A" | "B"; points: number; at: number; i: number }[] = []
  let i = 0
  for (const s of [...(game.liveScores ?? []), ...(game.scorekeeperScores ?? [])]) {
    const t = side(s.pid)
    if (t) all.push({ side: t, points: s.points, at: s.at ?? -Infinity, i: i++ })
  }
  for (const e of [...(game.liveEmpty ?? []), ...(game.scorekeeperEmpty ?? [])]) all.push({ side: e.team, points: 0, at: e.at, i: i++ })
  return all.sort((x, y) => x.at - y.at || x.i - y.i).map(({ side, points }) => ({ side, points }))
}

const hasEmpty = (g: Game) => (g.liveEmpty?.length ?? 0) + (g.scorekeeperEmpty?.length ?? 0) > 0

function ballOddsAfter(trips: Trip[], target: number, pregameA: number | null, r: BallRates): number {
  let a = 0
  let b = 0
  const t: Trips = { tripsA: 0, scoredA: 0, tripsB: 0, scoredB: 0 }
  for (const x of trips) {
    if (x.side === "A") {
      a += x.points
      t.tripsA++
      if (x.points) t.scoredA++
    } else {
      b += x.points
      t.tripsB++
      if (x.points) t.scoredB++
    }
  }
  const last = trips.at(-1)
  const ball = last ? (last.side === "A" ? "B" : "A") : null
  return winProbabilityWithBall(a, b, target, pregameA, ball, r, t)
}

export interface LiveOddsNow {
  pA: number
  pregameA: number | null
  withBall: boolean // the odds know who has the ball
  ball: "A" | "B" | null
}

export function liveOdds(game: Game): LiveOddsNow {
  const plain = liveWinProbability(game)
  if (!rates || !hasEmpty(game)) return { ...plain, withBall: false, ball: null }
  const trips = tripsInOrder(game)
  const last = trips.at(-1)
  return { pA: ballOddsAfter(trips, liveTargetOf(game), plain.pregameA, rates), pregameA: plain.pregameA, withBall: true, ball: last ? (last.side === "A" ? "B" : "A") : null }
}

// Team A's chance at the tip and after every trip (score-only: after every basket), for the momentum line.
export function liveOddsHistory(game: Game): number[] {
  const { pregameA } = liveWinProbability(game)
  const target = liveTargetOf(game)
  const trips = tripsInOrder(game)
  if (!rates || !hasEmpty(game)) {
    const out = [winProbabilityFrom(0, 0, target, pregameA)]
    let a = 0, b = 0, nA = 0, nB = 0
    for (const x of trips) {
      if (x.side === "A") (a += x.points), nA++
      else (b += x.points), nB++
      out.push(winProbabilityFrom(a, b, target, pregameA, nA, nB))
    }
    return out
  }
  const r = rates
  return Array.from({ length: trips.length + 1 }, (_, k) => ballOddsAfter(trips.slice(0, k), target, pregameA, r))
}

function patch(state: PooleanState, id: string, fn: (g: Game) => Game): PooleanState {
  return { ...state, games: state.games.map((g) => (g.id === id ? fn(g) : g)) }
}

// The editor's tap: a trip by `team` that ended without a basket.
export function addEmptyTrip(state: PooleanState, id: string, team: "A" | "B", kind: EmptyTrip["kind"], at = Date.now()): PooleanState {
  return patch(state, id, (g) => ({ ...g, liveEmpty: [...(g.liveEmpty ?? []), { team, kind, at }] }))
}

// The editor's undo: takes back the newest of their own baskets and empty trips.
export function undoLast(state: PooleanState, id: string): PooleanState {
  return patch(state, id, (g) => {
    const scores = g.liveScores ?? []
    const empty = g.liveEmpty ?? []
    const lastScore = scores.at(-1)
    const lastEmpty = empty.at(-1)
    if (lastEmpty && (!lastScore || (lastScore.at ?? 0) <= lastEmpty.at)) return { ...g, liveEmpty: empty.slice(0, -1) }
    return { ...g, liveScores: scores.slice(0, -1) }
  })
}
