import { nightOrder } from "@/lib/fatigue"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// Hot and cold (asked 2026-12-30, "more fun graphs and charts"): each player's 2s and 3s in the order they took them, as the points a shot
// over their last WINDOW, so a hot stretch is a hill and a cold one a valley. Over their games under the current filters. WINDOW shots is
// few: a shooter who never changed would still draw waves about this tall (`usual`, the middle two thirds of windows by luck alone).

export const WINDOW = 10
export const MIN_SHOTS = 20

export interface Stretch { from: number; to: number; pps: number; made: number; dates: [string, string] } // shots from..to, counted from 0
export interface HotRow {
  id: string
  shots: { game: string; date: string; event: string; points: number }[] // points scored on it
  roll: number[] // roll[i] is the points a shot over shots i-WINDOW+1..i, from the WINDOWth shot on (roll[0] is shot WINDOW-1)
  pps: number
  usual: number
  hot: Stretch
  cold: Stretch
  now: number
}
export interface HotCold { rows: HotRow[]; league: number }

const inOrder = (g: Game) => {
  const evs = g.scoringEvents.filter((e) => e.points === 2 || e.points === 3)
  return evs.every((e) => typeof e.videoTime === "number") ? [...evs].sort((a, b) => a.videoTime! - b.videoTime!) : evs
}

export function hotCold(state: PooleanState): HotCold {
  const rows: HotRow[] = []
  let points = 0
  let taken = 0
  for (const p of state.players) {
    const games = qualifyingGamesForPlayer(state, p.id)
    const mine = new Set(games.map((g) => g.id))
    const dates = [...new Set(games.map((g) => g.date))].sort()
    const shots = dates.flatMap((d) => nightOrder(state, d)).filter((g) => mine.has(g.id)).flatMap((g) =>
      inOrder(g).filter((e) => e.scorerId === p.id).map((e) => ({ game: g.id, date: g.date || "", event: e.id, points: e.made === false ? 0 : e.points })))
    const sum = shots.reduce((s, x) => s + x.points, 0)
    points += sum
    taken += shots.length
    if (shots.length < MIN_SHOTS) continue
    const roll: number[] = []
    let run = 0
    shots.forEach((x, i) => {
      run += x.points
      if (i >= WINDOW) run -= shots[i - WINDOW].points
      if (i >= WINDOW - 1) roll.push(run / WINDOW)
    })
    const stretch = (k: number): Stretch => {
      const part = shots.slice(k, k + WINDOW)
      return { from: k, to: k + WINDOW - 1, pps: roll[k], made: part.filter((x) => x.points > 0).length, dates: [part[0].date, part[part.length - 1].date] }
    }
    const pps = sum / shots.length
    // The newest of the best (and of the worst) when two stretches tie.
    rows.push({
      id: p.id, shots, roll, pps,
      usual: Math.sqrt(shots.reduce((s, x) => s + (x.points - pps) ** 2, 0) / shots.length / WINDOW),
      hot: stretch(roll.lastIndexOf(Math.max(...roll))), cold: stretch(roll.lastIndexOf(Math.min(...roll))), now: roll[roll.length - 1],
    })
  }
  rows.sort((a, b) => b.now - b.pps - (a.now - a.pps) || a.id.localeCompare(b.id))
  return { rows, league: taken ? points / taken : 0 }
}
