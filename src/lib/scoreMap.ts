import { countsForBeatRate } from "@/lib/beatRate"
import { DEFAULT_TARGET } from "@/lib/live"
import { possessionOdds, tripRates } from "@/lib/shotChoice"
import type { Game, PooleanState } from "@/lib/types"

// The score map (2026-12-23): how likely a team is to win at every score, and how much the next basket is worth there, for even teams at
// the league's rates per trip (the same race as Is a 3 worth it?). Beside it, how teams at that score really finished in filmed games to
// the same target. The live odds give one game's line; this is every score at once.

export const MIN_TRIPS = 60 // league trips before the map is drawn

export interface ScoreCell {
  win: number // our win chance, the average of having the ball and not
  swing: number // our win chance if we score the next 2 less if they do
  seen: number // times a team stood at this score in a filmed game to this target
  won: number // of those, how many went on to win
}
export interface ScoreMap {
  target: number
  targets: number[] // the targets with filmed games, for the picker
  games: number
  cells: ScoreCell[][] // [us][them], 0 up to target - 1
}

const targetOf = (g: Game) => g.liveTarget ?? DEFAULT_TARGET
const usable = (g: Game) => countsForBeatRate(g) && !g.test

// The scores a game went through, tip included, and whether Team A won.
function path(g: Game): { at: [number, number][]; aWon: boolean } | null {
  const evs = [...g.scoringEvents]
  if (evs.every((e) => typeof e.videoTime === "number")) evs.sort((x, y) => x.videoTime! - y.videoTime!)
  let a = 0
  let b = 0
  const at: [number, number][] = [[0, 0]]
  for (const e of evs) {
    if (e.made === false) continue
    if (g.teamA.includes(e.scorerId)) a += e.points
    else if (g.teamB.includes(e.scorerId)) b += e.points
    else continue
    at.push([a, b])
  }
  return a === b ? null : { at, aWon: a > b }
}

export function scoreMap(state: PooleanState, want?: number): ScoreMap | null {
  const { t2, t3, trips } = tripRates(state)
  if (trips < MIN_TRIPS) return null
  const games = state.games.filter(usable)
  const targets = [...new Set(games.map(targetOf))].sort((x, y) => x - y)
  const target = want && targets.includes(want) ? want : targets.includes(DEFAULT_TARGET) ? DEFAULT_TARGET : (targets.at(-1) ?? DEFAULT_TARGET)
  const W = possessionOdds(target, t2, t3)
  const cells: ScoreCell[][] = Array.from({ length: target }, (_, a) =>
    Array.from({ length: target }, (_, b) => ({
      win: (W(a, b, true) + W(a, b, false)) / 2,
      swing: W(a + 2, b, false) - W(a, b + 2, true),
      seen: 0,
      won: 0,
    })),
  )
  const mine = games.filter((g) => targetOf(g) === target)
  for (const g of mine) {
    const p = path(g)
    if (!p) continue
    for (const [a, b] of p.at) {
      if (a >= target || b >= target) continue
      // Each score counts from both sides; a tie is the same square for both teams, one of which won.
      cells[a][b].seen++
      cells[a][b].won += p.aWon ? 1 : 0
      cells[b][a].seen++
      cells[b][a].won += p.aWon ? 0 : 1
    }
  }
  return { target, targets, games: mine.length, cells }
}

// The score where the next basket is worth most.
export function biggestMoment(m: ScoreMap): { us: number; them: number; swing: number } {
  let best = { us: 0, them: 0, swing: -1 }
  m.cells.forEach((row, us) => row.forEach((c, them) => { if (us >= them && c.swing > best.swing + 1e-9) best = { us, them, swing: c.swing } }))
  return best
}

// The smallest lead that is at least `sure` to win with the other team on `them`.
export function safeLead(m: ScoreMap, them: number, sure = 0.9): number | null {
  for (let us = them; us < m.target; us++) if (m.cells[us][them].win >= sure) return us - them
  return null
}
