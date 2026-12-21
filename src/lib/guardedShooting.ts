import { countsForBeatRate } from "@/lib/beatRate"
import { adjustedFit } from "@/lib/playerDefense"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState, ScoringEvent } from "@/lib/types"

// Scoring when guarded (asked 2026-12-12, "new stats or insights": the one idea the site did not already answer). Each player's points a shot
// when open (no contest, a light one, or the defender beaten) against guarded (a medium or heavy contest), 2s and 3s only, over their games
// under the current filters. The classic "Shot Types: Open vs. Contested" panel splits the league by shot type; this splits each player.
// Ranked by guarded points a shot leaned toward the league's by LEAN shots, so a few lucky guarded makes do not top it.

export const MIN_SIDE = 5 // shots open and shots guarded before a player is listed
export const THIN = 12 // fewer guarded shots than this is an early read (italics)
export const LEAN = 8

export const OPEN_LEVELS: readonly string[] = ["none", "light", "beat"]
export const GUARDED_LEVELS: readonly string[] = ["medium", "heavy"]

export interface Side { shots: number; points: number; pps: number }
// Adjusted shooting (asked 2026-12-21): the shooter's side of Who stops whom's adjusted defense fit, every 2 and 3 with the shooter and
// each defender fitted together. `adjusted` is points a shot over the league's for the shot's value against average defenders; `faced`
// is how many points a shot the defenders they drew keep off on average (higher is tougher guarding). The fit counts the same games as
// Who stops whom (balanced teams, every player's games), not each player's outlier-filtered games.
export interface GuardedRow { id: string; name: string; open: Side; guarded: Side; change: number; leaned: number; thin: boolean; adjusted: number | null; faced: number | null }
export interface GuardedShooting { rows: GuardedRow[]; league: { open: Side; guarded: Side } }

const side = (shots: ScoringEvent[]): Side => {
  const points = shots.reduce((n, e) => n + (e.made !== false ? e.points : 0), 0)
  return { shots: shots.length, points, pps: shots.length ? points / shots.length : 0 }
}
const isOpen = (e: ScoringEvent) => OPEN_LEVELS.includes(e.contestLevel ?? "")
const isGuarded = (e: ScoringEvent) => GUARDED_LEVELS.includes(e.contestLevel ?? "")

export function guardedShooting(state: PooleanState): GuardedShooting {
  const all = { open: [] as ScoringEvent[], guarded: [] as ScoringEvent[] }
  const per = state.players.map((p) => {
    const mine = qualifyingGamesForPlayer(state, p.id).flatMap((g) => g.scoringEvents.filter((e) => e.scorerId === p.id && (e.points === 2 || e.points === 3)))
    const open = mine.filter(isOpen)
    const guarded = mine.filter(isGuarded)
    all.open.push(...open)
    all.guarded.push(...guarded)
    return { p, open: side(open), guarded: side(guarded) }
  })
  const league = { open: side(all.open), guarded: side(all.guarded) }
  const fit = adjustedFit(state.games.filter(countsForBeatRate))
  const rows = per
    .filter((r) => r.open.shots >= MIN_SIDE && r.guarded.shots >= MIN_SIDE)
    .map((r) => ({
      id: r.p.id,
      name: r.p.name,
      open: r.open,
      guarded: r.guarded,
      change: r.guarded.pps - r.open.pps,
      leaned: (r.guarded.points + LEAN * league.guarded.pps) / (r.guarded.shots + LEAN),
      thin: r.guarded.shots < THIN,
      adjusted: fit.shoot.get(r.p.id) ?? null,
      faced: fit.faced.get(r.p.id) ?? null,
    }))
    .sort((a, b) => b.leaned - a.leaned)
  return { rows, league }
}
