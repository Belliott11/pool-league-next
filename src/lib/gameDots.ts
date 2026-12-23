import { pointsAdded } from "@/lib/epa"
import { PER } from "@/lib/per"
import { defensiveRating, gameDefenseStats, getGameStats, offensiveRating, paceOf, perNormalGame, qualifyingGamesForPlayer, shootingStats } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Every game as a dot (2026-12-23): each player's filmed games one by one on a line, so a steady player and a streaky one with the same
// average look different. Every number is for a normal-length game. A player's average is the leaderboard's (the total over their games' length),
// not the middle of the dots. A game stopped early counts in the average, as it does there, but is drawn hollow and left out of the range
// and the spread: a few minutes stretched to a full game says little.

export type DotStat = "points" | "twoWay" | "added"
export const DOT_STATS: { key: DotStat; label: string; words: string }[] = [
  { key: "points", label: "Points", words: "points" },
  { key: "twoWay", label: "Two-Way", words: "Two-Way" },
  { key: "added", label: "Points added", words: "points added" },
]
export const MIN_GAMES = 3

export interface Dot { game: string; date: string; value: number; short: boolean } // short: stopped early
export interface DotRow { id: string; dots: Dot[]; avg: number; low: number; high: number; spread: number } // spread: the standard deviation of the dots
export interface GameDots { rows: DotRow[]; avg: number } // avg: over every dot

export function gameDots(state: PooleanState, stat: DotStat): GameDots {
  const rows: DotRow[] = []
  for (const p of state.players) {
    const games = qualifyingGamesForPlayer(state, p.id)
    if (games.filter((g) => !g.stoppedEarly).length < MIN_GAMES) continue
    let total = 0
    const dots = games.map((g): Dot => {
      const s = getGameStats(g, p.id)
      const raw =
        stat === "points" ? s.pts
        : stat === "twoWay" ? offensiveRating(s, shootingStats(g, p.id)) + defensiveRating(s, gameDefenseStats(g, p.id))
        : (pointsAdded(state, { only: g.id }).rows.find((r) => r.id === p.id)?.total ?? 0)
      total += raw
      return { game: g.id, date: g.date || "", value: (raw / paceOf(g)) * PER, short: !!g.stoppedEarly }
    })
    const v = dots.filter((d) => !d.short).map((d) => d.value)
    const mean = v.reduce((a, b) => a + b, 0) / v.length
    rows.push({ id: p.id, dots, avg: perNormalGame(total, games) ?? 0, low: Math.min(...v), high: Math.max(...v), spread: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1)) })
  }
  rows.sort((a, b) => b.avg - a.avg || a.id.localeCompare(b.id))
  const all = rows.flatMap((r) => r.dots.filter((d) => !d.short))
  return { rows, avg: all.length ? all.reduce((s, d) => s + d.value, 0) / all.length : 0 }
}
