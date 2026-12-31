import { countsForBeatRate } from "@/lib/beatRate"
import { shotZone } from "@/lib/insight"
import { defendersOf } from "@/lib/matchupRecord"
import type { GridCell } from "@/lib/shotGrid"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Shot distance as a grid, for and against (asked 2026-12-31, in place of the classic Shot Distance and Defensive Shot Distance tables): a
// square a player and distance, its size how many of their shots come from there and its color points a shot against the league from the
// same distance, leaned by LEAN shots. Against: the shots they guarded (Who stops whom's rule, a double team half each), so there a
// lower number is the good one.

export const ZONES = ["close", "mid", "line", "deep"] as const
export type Distance = (typeof ZONES)[number]
export const ZONE_LABEL: Record<Distance, string> = { close: "Close", mid: "Longer 2s", line: "3s at the line", deep: "Deep 3s" }
export const ZONE_HEAD: Record<Distance, string> = { close: "Close", mid: "Long 2", line: "3", deep: "Deep 3" }
export const LEAN = 6
export const MIN_SHOTS = 10
export const MIN_GUARDED = 8

export interface DistanceRow { id: string | null; shots: number; pps: number; cells: Partial<Record<Distance, GridCell>> } // id null: the league; lean: against the league from there
export interface DistanceGrid { zones: Distance[]; league: DistanceRow; rows: DistanceRow[] }

function rowOf(games: Game[], id: string | null, weigh: (g: Game, e: ScoringEvent) => number, league: DistanceRow | null): DistanceRow {
  const cells: DistanceRow["cells"] = {}
  let shots = 0
  let points = 0
  for (const g of games)
    for (const e of g.scoringEvents) {
      if (e.points !== 2 && e.points !== 3) continue
      const z = shotZone(e) as Distance
      const w = ZONES.includes(z) ? weigh(g, e) : 0
      if (!w) continue
      const c = (cells[z] ??= { shots: 0, made: 0, points: 0, pps: 0, share: 0, lean: 0, plays: [] })
      shots += w
      c.shots += w
      if (e.made !== false) { c.made += w; c.points += w * e.points; points += w * e.points }
      c.plays.push({ game: g.id, event: e.id })
    }
  for (const [z, c] of Object.entries(cells) as [Distance, GridCell][]) {
    c.pps = c.points / c.shots
    c.share = c.shots / shots
    const from = league?.cells[z]?.pps ?? c.pps
    c.lean = (c.points + LEAN * from) / (c.shots + LEAN) - from
  }
  return { id, shots, pps: shots ? points / shots : 0, cells }
}

export function distanceGrid(state: PooleanState, against = false): DistanceGrid {
  const guard = (id: string | null) => (g: Game, e: ScoringEvent) => {
    const d = defendersOf(g, e)
    return id === null ? (d.length ? 1 : 0) : d.includes(id) ? 1 / d.length : 0
  }
  const took = (id: string | null) => (_: Game, e: ScoringEvent) => (id === null || e.scorerId === id ? 1 : 0)
  const weigh = against ? guard : took
  const league = rowOf(state.games.filter(countsForBeatRate), null, weigh(null), null)
  const rows = state.players
    .map((p) => rowOf(qualifyingGamesForPlayer(state, p.id).filter(countsForBeatRate), p.id, weigh(p.id), league))
    .filter((r) => r.shots >= (against ? MIN_GUARDED : MIN_SHOTS))
    .sort((a, b) => b.shots - a.shots || a.id!.localeCompare(b.id!))
  return { zones: ZONES.filter((z) => league.cells[z]), league, rows }
}
