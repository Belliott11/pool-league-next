import { matchups } from "@/lib/evenTeams"
import { DEFAULT_TARGET, POINT_MIX } from "@/lib/live"
import { raceWin } from "@/lib/race"
import type { PooleanState } from "@/lib/types"

// What an extra player is worth: every result with one more player on one side (3 on 2, 4 on 3), how often the bigger team won, and the
// head start for the short team that would have made those games even. The bigger team's win share leans on 50/50 by LEAN games; the
// head start comes from the race to the target (race.ts): the basket share that wins that often, then the fewest points of head start
// that bring it back to about even. Every result counts, filmed or not, whatever the filters (the question is about team size itself).

export const LEAN = 4 // games of 50/50 added to the bigger team's record before working out a head start
export const MIN_GAMES = 6

export interface ExtraPlayer {
  games: number
  bigWon: number
  share: number // the bigger team's win share, leaned on 50/50
  target: number
  headStart: number // points for the short team that make it about even; 0 when the extra player has not helped
  after: number // the bigger team's chance with that head start
}

function basketShare(target: number, win: number): number {
  let lo = 0.05
  let hi = 0.95
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (raceWin(0, 0, target, mid, POINT_MIX) < win) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export function extraPlayer(state: PooleanState, target = DEFAULT_TARGET): ExtraPlayer | null {
  const games = matchups(state).filter((m) => Math.abs(m.a.length - m.b.length) === 1)
  if (games.length < MIN_GAMES) return null
  const bigWon = games.filter((m) => (m.a.length > m.b.length ? "A" : "B") === m.winner).length
  const share = (bigWon + LEAN / 2) / (games.length + LEAN)
  if (share <= 0.5) return { games: games.length, bigWon, share, target, headStart: 0, after: share }
  const q = basketShare(target, share)
  // The smallest head start that brings the bigger team to 50% or below, or the one before it when that is closer to even.
  let h = 0
  while (h < target - 2 && raceWin(0, h + 1, target, q, POINT_MIX) > 0.5) h++
  const next = raceWin(0, h + 1, target, q, POINT_MIX)
  const here = raceWin(0, h, target, q, POINT_MIX)
  const pick = Math.abs(next - 0.5) < Math.abs(here - 0.5) ? h + 1 : h
  return { games: games.length, bigWon, share, target, headStart: pick, after: raceWin(0, pick, target, q, POINT_MIX) }
}
