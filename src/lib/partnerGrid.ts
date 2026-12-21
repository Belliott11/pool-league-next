import { allResults, oldGames } from "@/lib/hallOfFame"
import { filters } from "@/lib/filters"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Partner grid (asked 2026-12-21): every pair of regulars as a square, coloured by their record on the same team over every result (the
// old site's list, then this site's games), the win rate pulled toward even by 5 games as the duo awards and the deep dive's pairs are.
// A picture of the deep dive's Lineups pairs for everyone at once. Uneven games are left out unless the Filters include them, as there.

export const MIN_PLAYER = 8 // results before a player gets a row
export const MAX_PLAYERS = 12
export const MIN_PAIR = 3 // games together before a square is coloured
export const LEAN = 5

export interface Cell { gp: number; w: number; rate: number }
export interface Grid { ids: string[]; cells: Map<string, Cell>; games: Map<string, number> }

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

export function partnerGrid(state: PooleanState, old: RealGame[] = oldGames()): Grid {
  const rows = allResults(state, old).filter((r) => filters().imbalanced || r.won.length === r.lost.length)
  const games = new Map<string, number>()
  const cells = new Map<string, Cell>()
  for (const r of rows)
    for (const [team, won] of [[r.won, true], [r.lost, false]] as const) {
      for (const id of team) games.set(id, (games.get(id) ?? 0) + 1)
      for (let i = 0; i < team.length; i++)
        for (let j = i + 1; j < team.length; j++) {
          const k = pairKey(team[i], team[j])
          const c = cells.get(k) ?? cells.set(k, { gp: 0, w: 0, rate: 0.5 }).get(k)!
          c.gp++
          if (won) c.w++
        }
    }
  for (const c of cells.values()) c.rate = (c.w + LEAN / 2) / (c.gp + LEAN)
  const known = new Set(state.players.map((p) => p.id))
  const ids = [...games].filter(([id, n]) => n >= MIN_PLAYER && known.has(id)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_PLAYERS).map(([id]) => id)
  return { ids, cells, games }
}
