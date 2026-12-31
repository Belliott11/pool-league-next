import { allResults, oldGames } from "@/lib/hallOfFame"
import { LEAN, MAX_PLAYERS, MIN_PLAYER } from "@/lib/partnerGrid"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Who beats whom (asked 2026-12-31): every regular's record against every other, the other half of the partner grid. Every result on
// record whatever the Filters, uneven games too, so a square always says what Settle it says for the same two.

export const MIN_MEET = 3 // games against each other before a square is coloured

export interface Versus { w: number; l: number; rate: number } // the row player's wins and losses; rate leans to even by LEAN games
export interface BeatGrid { ids: string[]; cells: Map<string, Versus>; edge: { id: string; over: string; v: Versus } | null }

export const versusKey = (row: string, column: string) => `${row}|${column}`

export function beatGrid(state: PooleanState, old: RealGame[] = oldGames()): BeatGrid {
  const games = new Map<string, number>()
  const cells = new Map<string, Versus>()
  const at = (r: string, c: string) => cells.get(versusKey(r, c)) ?? cells.set(versusKey(r, c), { w: 0, l: 0, rate: 0.5 }).get(versusKey(r, c))!
  for (const g of allResults(state, old)) {
    for (const id of [...g.won, ...g.lost]) games.set(id, (games.get(id) ?? 0) + 1)
    for (const x of g.won)
      for (const y of g.lost) {
        at(x, y).w++
        at(y, x).l++
      }
  }
  for (const v of cells.values()) v.rate = (v.w + LEAN / 2) / (v.w + v.l + LEAN)
  const known = new Set(state.players.map((p) => p.id))
  const ids = [...games].filter(([id, n]) => n >= MIN_PLAYER && known.has(id)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_PLAYERS).map(([id]) => id)
  const top = ids.flatMap((id) => ids.flatMap((over) => { const v = cells.get(versusKey(id, over)); return v && v.w + v.l >= MIN_MEET && v.rate > 0.5 ? [{ id, over, v }] : [] }))
    .sort((a, b) => b.v.rate - a.v.rate || b.v.w - a.v.w || a.id.localeCompare(b.id) || a.over.localeCompare(b.over))[0]
  return { ids, cells, edge: top ?? null }
}

/** Who a player beats most and loses to most, over people met MIN_MEET times. Null on a side where nobody is past even. */
export function bestAndWorst(g: BeatGrid, id: string): { beats: string | null; losesTo: string | null } {
  const met = g.ids.flatMap((o) => { const v = g.cells.get(versusKey(id, o)); return v && v.w + v.l >= MIN_MEET ? [{ o, v }] : [] }).sort((a, b) => b.v.rate - a.v.rate || a.o.localeCompare(b.o))
  const hi = met[0], lo = met.at(-1)
  return { beats: hi && hi.v.rate > 0.5 ? hi.o : null, losesTo: lo && lo.v.rate < 0.5 ? lo.o : null }
}
