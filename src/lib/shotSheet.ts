import { playValues } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { outlierGames } from "@/lib/stats"
import { ZONES, zoneOfShot, type ValueZone } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Everyone's shots side by side (asked 2026-12-31): a small court a player with every shot they have a marked spot for. The same games as Who
// owns which spot: even teams unless the Filters include uneven ones, each player's own outlier games left out.

export const MIN_SHOTS = 3
export const THIN = 10 // under this many a player's court is marked as thin

export interface SheetShot { x: number; y: number; points: 2 | 3; made: boolean }
export interface Sheet {
  id: string
  shots: SheetShot[]
  made: number
  points: number
  most: ValueZone | null // the part of the court they shoot from most, null when it is a tie
  threes: number // share of shots that are 3s
}

export function shotSheet(state: PooleanState): Sheet[] {
  const skips = new Map<string, Set<string>>()
  const outOf = (id: string) => skips.get(id) ?? skips.set(id, outlierGames(state, id) ?? new Set()).get(id)!
  const by = new Map<string, SheetShot[]>()
  for (const p of playValues(state, filmedGames(state).filter(sizeAllowed).map((g) => g.id))) {
    if (p.kind !== "shot" || !p.spot || (p.points !== 2 && p.points !== 3) || outOf(p.player).has(p.gameId)) continue
    const list = by.get(p.player) ?? by.set(p.player, []).get(p.player)!
    list.push({ x: p.spot.x, y: p.spot.y, points: p.points, made: !!p.made })
  }
  return [...by].filter(([, s]) => s.length >= MIN_SHOTS).map(([id, shots]): Sheet => {
    const zones = ZONES.map((z) => ({ z, n: shots.filter((s) => zoneOfShot(s.points, s) === z).length })).sort((a, b) => b.n - a.n)
    return {
      id,
      shots,
      made: shots.filter((s) => s.made).length,
      points: shots.reduce((n, s) => n + (s.made ? s.points : 0), 0),
      most: zones[0].n > zones[1].n ? zones[0].z : null,
      threes: shots.filter((s) => s.points === 3).length / shots.length,
    }
  }).sort((a, b) => b.shots.length - a.shots.length || a.id.localeCompare(b.id))
}
