import { playValues } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { outlierGames } from "@/lib/stats"
import { ZONES, zoneOfShot, type ValueZone } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Off a pass or on their own, by spot (asked 2026-12-21): every made 2 and 3 with a marked spot, on the court, by whether a teammate set
// it up, and the share off a pass in each of valueMap.ts's zones. The points recipe counts them; this shows where. For the league or one
// scorer. Same games as Where they add value.

export const MIN_MAKES = 5 // makes before a player has a map
export const THIN = 5 // fewer makes than this in a zone is an early read (italics)

export interface MakeDot { x: number; y: number; points: number; passed: boolean }
export interface PassMap { dots: MakeDot[]; passed: number; zones: { zone: ValueZone; makes: number; passed: number }[] }

export function passMap(state: PooleanState, pid?: string): PassMap {
  const skips = new Map<string, Set<string>>()
  const outOf = (id: string) => skips.get(id) ?? skips.set(id, outlierGames(state, id) ?? new Set()).get(id)!
  const zones = ZONES.map((zone) => ({ zone, makes: 0, passed: 0 }))
  const dots: MakeDot[] = []
  for (const v of playValues(state, filmedGames(state).filter(sizeAllowed).map((g) => g.id))) {
    if (v.kind !== "shot" || !v.made || !v.spot || (pid && v.player !== pid) || outOf(v.player).has(v.gameId)) continue
    const z = zoneOfShot(v.points, v.spot)
    if (!z) continue
    const passed = !!v.passer
    dots.push({ x: v.spot.x, y: v.spot.y, points: v.points, passed })
    const c = zones[ZONES.indexOf(z)]
    c.makes++
    if (passed) c.passed++
  }
  return { dots, passed: dots.filter((d) => d.passed).length, zones: zones.filter((z) => z.makes > 0) }
}
