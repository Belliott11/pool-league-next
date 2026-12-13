/* eslint-disable @typescript-eslint/no-explicit-any */
import * as core from "@/lib/legacy-core"
import { LEAGUE_RANK_MIN_GP, LEAGUE_RANK_STATS, computeLeaderboard } from "@/lib/legacy-core"

// Win Shares needs the classic win-share fit, about half a second on a phone the first time (then kept on the phone), so the
// Player page shows every other rank at once and adds this one after it has painted (2026-12-13).
export const SLOW_RANKS = ["winShares"]

// computeLeagueRanks in legacy-core, step for step, without the slow ranks.
export function quickRanks(playerId: string): any[] {
  const board = (computeLeaderboard() as any[]).filter((r) => r.gp >= LEAGUE_RANK_MIN_GP)
  return (LEAGUE_RANK_STATS as any[])
    .filter((s) => !SLOW_RANKS.includes(s.key))
    .map((s) => {
      const entries = board.map((r) => ({ id: r.player.id, value: s.value(r) })).filter((e) => e.value !== null && e.value !== undefined && !Number.isNaN(e.value))
      entries.sort((a, b) => (s.higherBetter ? b.value - a.value : a.value - b.value))
      const i = entries.findIndex((e) => e.id === playerId)
      return i === -1 ? null : { ...s, rank: i + 1, of: entries.length, value: entries[i].value }
    })
    .filter(Boolean)
}

// True when the fit is already worked out or kept on this phone, so asking for it now costs next to nothing.
export function fitIsQuick(): boolean {
  if ((core as any).winSharesWeightsCache !== null) return true
  try {
    return !!globalThis.localStorage?.getItem("pooleanWinSharesFit")
  } catch {
    return false
  }
}
