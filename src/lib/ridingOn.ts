import { isFilmed } from "@/lib/filmed"
import { timelineOf } from "@/lib/oddsTimeline"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// What was riding on it (asked 2026-12-30): every shot and live-ball turnover as a dot on its player's line, as far along as the play
// mattered: the gap in their team's win chance between what happened and the other way it could have gone (the What if numbers on a game's
// Odds tab). Baskets are good, misses and turnovers bad. Only games with every play in order, over each player's games under the filters.

export const BIG = 0.2
export const MIN_PLAYS = 15

export interface Riding { game: string; date: string; t: number; kind: "made" | "miss" | "turnover"; points: number; stake: number; us: number; them: number }
export interface RidingRow { id: string; plays: Riding[]; big: number; good: number; top: Riding } // big plays, how many of them went in, the biggest

export function ridingOn(state: PooleanState): RidingRow[] {
  const rows: RidingRow[] = []
  for (const p of state.players) {
    const plays: Riding[] = []
    for (const g of qualifyingGamesForPlayer(state, p.id)) {
      if (!isFilmed(g) || g.stoppedEarly || g.liveInProgress) continue
      const line = timelineOf(state, g)
      if (!line.ball) continue
      for (const k of line.whatIfs) {
        if (k.playerId !== p.id || k.videoTime === null) continue
        const [us, them] = k.side === "A" ? [k.a, k.b] : [k.b, k.a]
        plays.push({ game: g.id, date: g.date || "", t: k.videoTime, kind: k.kind, points: k.points, stake: Math.abs(k.actual - k.flipped), us, them })
      }
    }
    if (plays.length < MIN_PLAYS) continue
    plays.sort((a, b) => b.stake - a.stake)
    const big = plays.filter((k) => k.stake >= BIG)
    rows.push({ id: p.id, plays, big: big.length, good: big.filter((k) => k.kind === "made").length, top: plays[0] })
  }
  return rows.sort((a, b) => b.big - a.big || b.top.stake - a.top.stake)
}
