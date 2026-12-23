import { playValues } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { outlierGames } from "@/lib/stats"
import { leaned, ZONES, zoneOfShot, type ValueZone } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Where they get scored on (asked 2026-12-21): points allowed a shot on the shots a player guarded, in valueMap.ts's seven zones, against
// what the league allows on a guarded shot from the same zone. Who guarded a shot is Who stops whom's rule (defendersOf, through playValues);
// a shot two players guarded counts half to each. A zone leans toward the league's by valueMap's LEAN shots. Same games as Where they add
// value: even teams unless the Filters include uneven ones, the defender's own outlier games left out.

export const MIN_GUARDED = 8 // shots guarded before a player has a map

export interface DefCell { shots: number; perShot: number; vsLeague: number } // vsLeague under zero is good: fewer points allowed
export interface DefRow { id: string; shots: number; zones: Partial<Record<ValueZone, DefCell>>; perShot: number }
export interface DefenseMap { league: Record<ValueZone, { shots: number; perShot: number; x: number; y: number }>; overall: number; rows: DefRow[] }

export function defenseMap(state: PooleanState): DefenseMap {
  const skips = new Map<string, Set<string>>()
  const outOf = (id: string) => skips.get(id) ?? skips.set(id, outlierGames(state, id) ?? new Set()).get(id)!
  const blank = () => ({ n: 0, p: 0, x: 0, y: 0 })
  const league = Object.fromEntries(ZONES.map((z) => [z, blank()])) as Record<ValueZone, ReturnType<typeof blank>>
  const by = new Map<string, Partial<Record<ValueZone, { n: number; p: number }>>>()
  for (const v of playValues(state, filmedGames(state).filter(sizeAllowed).map((g) => g.id))) {
    if (v.kind !== "shot" || v.defenders.length === 0) continue
    const z = zoneOfShot(v.points, v.spot)
    if (!z || !v.spot) continue
    const pts = v.made ? v.points : 0
    const l = league[z]
    l.n++
    l.p += pts
    l.x += v.spot.x
    l.y += v.spot.y
    const w = 1 / v.defenders.length
    for (const d of v.defenders) {
      if (outOf(d).has(v.gameId)) continue
      const mine = by.get(d) ?? by.set(d, {}).get(d)!
      const c = (mine[z] ??= { n: 0, p: 0 })
      c.n += w
      c.p += w * pts
    }
  }
  const lg = Object.fromEntries(ZONES.map((z) => {
    const a = league[z]
    return [z, { shots: a.n, perShot: a.n ? a.p / a.n : 0, x: a.n ? a.x / a.n : 50, y: a.n ? a.y / a.n : 50 }]
  })) as DefenseMap["league"]
  const all = ZONES.reduce((s, z) => ({ n: s.n + league[z].n, p: s.p + league[z].p }), { n: 0, p: 0 })
  const rows = [...by].map(([id, zs]): DefRow => {
    const zones: DefRow["zones"] = {}
    let shots = 0
    let points = 0
    for (const z of ZONES) {
      const a = zs[z]
      if (!a) continue
      shots += a.n
      points += a.p
      const perShot = leaned(a.p / a.n, lg[z].perShot, a.n)
      zones[z] = { shots: a.n, perShot, vsLeague: perShot - lg[z].perShot }
    }
    return { id, shots, zones, perShot: shots ? points / shots : 0 }
  }).filter((r) => r.shots >= MIN_GUARDED).sort((a, b) => b.shots - a.shots || a.id.localeCompare(b.id))
  return { league: lg, overall: all.n ? all.p / all.n : 0, rows }
}
