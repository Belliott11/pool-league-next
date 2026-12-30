import { countsForBeatRate } from "@/lib/beatRate"
import { KINDS, kindOf, type Kind } from "@/lib/shotMix"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// Shot types as a grid (asked 2026-12-30, in place of the classic Shot Type Efficiency text): a square a player and kind of shot, its size
// how often they take it and its color how well they score on it, against the league's average shot. The color leans on that average by
// LEAN shots, so one lucky heave is not the bluest square on the page; the number shown is their own.

export const MIN_SHOTS = 10
export const LEAN = 6
export const FULL = 0.5 // points a shot from the league's average at which a square is as dark as it gets

export interface GridCell { shots: number; made: number; points: number; pps: number; share: number; lean: number; plays: { game: string; event: string }[] } // lean: leaned points a shot less the league's average shot
export interface GridRow { id: string | null; shots: number; pps: number; cells: Partial<Record<Kind, GridCell>> } // id null: the league
export interface ShotGrid { kinds: Kind[]; league: GridRow; rows: GridRow[] }

function rowOf(games: Game[], id: string | null, average: number | null): GridRow {
  const cells: Partial<Record<Kind, GridCell>> = {}
  let shots = 0
  let points = 0
  for (const g of games)
    for (const e of g.scoringEvents) {
      if ((e.points !== 2 && e.points !== 3) || (id !== null && e.scorerId !== id)) continue
      const c = (cells[kindOf(e)] ??= { shots: 0, made: 0, points: 0, pps: 0, share: 0, lean: 0, plays: [] })
      shots++
      c.shots++
      if (e.made !== false) { c.made++; c.points += e.points; points += e.points }
      c.plays.push({ game: g.id, event: e.id })
    }
  const mean = average ?? (shots ? points / shots : 0)
  for (const c of Object.values(cells)) {
    c.pps = c.points / c.shots
    c.share = c.shots / shots
    c.lean = (c.points + LEAN * mean) / (c.shots + LEAN) - mean
  }
  return { id, shots, pps: shots ? points / shots : 0, cells }
}

export function shotGrid(state: PooleanState): ShotGrid {
  const league = rowOf(state.games.filter(countsForBeatRate), null, null)
  const rows = state.players
    .map((p) => rowOf(qualifyingGamesForPlayer(state, p.id).filter(countsForBeatRate), p.id, league.pps))
    .filter((r) => r.shots >= MIN_SHOTS)
    .sort((a, b) => b.shots - a.shots || a.id!.localeCompare(b.id!))
  return { kinds: KINDS.filter((k) => league.cells[k]), league, rows }
}
