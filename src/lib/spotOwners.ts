import { playValues } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { outlierGames } from "@/lib/stats"
import { ZONES, zoneOfShot, type ValueZone } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Who owns which spot (asked 2026-12-31): the player with the most points from each of valueMap.ts's seven parts of the court, and everyone
// behind them. Points, not a rate: it is who the league's scoring there comes from. Same games as Where they add value: even teams unless
// the Filters include uneven ones, each player's own outlier games left out.

export const MIN_POINTS = 4 // points from a spot before anyone owns it
export const MAX_SHARE = 2 // players level at the top; with more than that nobody owns it

export interface SpotRow { id: string; points: number; made: number; shots: number; plays: { game: string; event: string }[] }
export interface Spot {
  zone: ValueZone
  x: number // where the league's shots from here sit on average (shot-map units)
  y: number
  points: number
  rows: SpotRow[] // most points first
  owners: string[] // the leader, or two level at the top; empty when it is still up for grabs
}

export function spotOwners(state: PooleanState): Spot[] {
  const skips = new Map<string, Set<string>>()
  const outOf = (id: string) => skips.get(id) ?? skips.set(id, outlierGames(state, id) ?? new Set()).get(id)!
  const by = new Map<ValueZone, { n: number; x: number; y: number; rows: Map<string, SpotRow> }>()
  for (const p of playValues(state, filmedGames(state).filter(sizeAllowed).map((g) => g.id))) {
    if (p.kind !== "shot" || !p.spot || outOf(p.player).has(p.gameId)) continue
    const z = zoneOfShot(p.points, p.spot)
    if (!z) continue
    const a = by.get(z) ?? by.set(z, { n: 0, x: 0, y: 0, rows: new Map() }).get(z)!
    a.n++
    a.x += p.spot.x
    a.y += p.spot.y
    const r = a.rows.get(p.player) ?? a.rows.set(p.player, { id: p.player, points: 0, made: 0, shots: 0, plays: [] }).get(p.player)!
    r.shots++
    r.plays.push({ game: p.gameId, event: p.id })
    if (p.made) {
      r.made++
      r.points += p.points
    }
  }
  return ZONES.flatMap((zone) => {
    const a = by.get(zone)
    if (!a) return []
    const rows = [...a.rows.values()].sort((p, q) => q.points - p.points || p.shots - q.shots || p.id.localeCompare(q.id))
    const level = rows.filter((r) => r.points === rows[0].points).map((r) => r.id)
    return [{ zone, x: a.x / a.n, y: a.y / a.n, points: rows.reduce((s, r) => s + r.points, 0), rows, owners: rows[0].points >= MIN_POINTS && level.length <= MAX_SHARE ? level : [] }]
  })
}

/** How many spots each player owns, most first. A shared spot counts for everyone level on it. */
export function spotCounts(spots: Spot[]): { id: string; n: number }[] {
  const n = new Map<string, number>()
  for (const s of spots) for (const id of s.owners) n.set(id, (n.get(id) ?? 0) + 1)
  return [...n].map(([id, k]) => ({ id, n: k })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
}
