import { playValues } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { outlierGames } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Where each player adds value: Points added a shot (epa.ts's play value: what the shot left the trip worth, less a trip's usual worth, so a
// miss their team keeps costs less than one that goes out of bounds) in seven zones of the court, against the league's in the same zone.
// A player's zone leans toward the league's by LEAN shots. Follows the filters like Points added: even teams unless imbalanced games are
// included, each player's own outlier games left out.

export const LEAN = 8
export const MIN_SHOTS = 4 // shots in a zone before it is drawn
export const THIN = 10 // italics under this
export const CLOSE = 30 // distance from the rim (shot-map units) for a close 2, as the film room's

export const ZONES = ["close", "2-left", "2-middle", "2-right", "3-left", "3-middle", "3-right"] as const
export type ValueZone = (typeof ZONES)[number]
export const ZONE_TEXT: Record<ValueZone, string> = {
  close: "Close 2s",
  "2-left": "2s from the left",
  "2-middle": "2s from the middle",
  "2-right": "2s from the right",
  "3-left": "3s from the left",
  "3-middle": "3s from the middle",
  "3-right": "3s from the right",
}

export function zoneOfShot(points: number, spot: { x: number; y: number } | null): ValueZone | null {
  if (!spot || (points !== 2 && points !== 3)) return null
  const side = spot.x < 33 ? "left" : spot.x > 67 ? "right" : "middle"
  if (points === 3) return `3-${side}`
  return Math.hypot(spot.x - 50, spot.y) <= CLOSE ? "close" : `2-${side}`
}

export const leaned = (raw: number, league: number, n: number) => (n * raw + LEAN * league) / (n + LEAN)

export interface ZoneCell {
  shots: number
  perShot: number // leaned toward the league's
  vsLeague: number
  x: number // where this player's shots from the zone sit on average (shot-map units)
  y: number
}
export interface ValueRow {
  id: string
  shots: number
  zones: Partial<Record<ValueZone, ZoneCell>>
}
export interface ValueMap {
  league: Record<ValueZone, { shots: number; perShot: number; x: number; y: number }>
  rows: ValueRow[]
}

export function valueMap(state: PooleanState): ValueMap {
  const games = filmedGames(state).filter(sizeAllowed)
  const skips = new Map<string, Set<string>>()
  const outOf = (id: string) => skips.get(id) ?? skips.set(id, outlierGames(state, id) ?? new Set()).get(id)!
  type Acc = { n: number; v: number; x: number; y: number }
  const blank = (): Acc => ({ n: 0, v: 0, x: 0, y: 0 })
  const league = Object.fromEntries(ZONES.map((z) => [z, blank()])) as Record<ValueZone, Acc>
  const byPlayer = new Map<string, Partial<Record<ValueZone, Acc>>>()
  for (const p of playValues(state, games.map((g) => g.id))) {
    if (p.kind !== "shot" || outOf(p.player).has(p.gameId)) continue
    const z = zoneOfShot(p.points, p.spot)
    if (!z || !p.spot) continue
    const mine = byPlayer.get(p.player) ?? byPlayer.set(p.player, {}).get(p.player)!
    for (const a of [league[z], (mine[z] ??= blank())]) {
      a.n++
      a.v += p.value
      a.x += p.spot.x
      a.y += p.spot.y
    }
  }
  const lg = Object.fromEntries(ZONES.map((z) => {
    const a = league[z]
    return [z, { shots: a.n, perShot: a.n ? a.v / a.n : 0, x: a.n ? a.x / a.n : 50, y: a.n ? a.y / a.n : 50 }]
  })) as ValueMap["league"]
  const rows: ValueRow[] = [...byPlayer].map(([id, zs]) => {
    const zones: ValueRow["zones"] = {}
    let shots = 0
    for (const z of ZONES) {
      const a = zs[z]
      if (!a) continue
      shots += a.n
      const perShot = leaned(a.v / a.n, lg[z].perShot, a.n)
      zones[z] = { shots: a.n, perShot, vsLeague: perShot - lg[z].perShot, x: a.x / a.n, y: a.y / a.n }
    }
    return { id, shots, zones }
  })
  rows.sort((a, b) => b.shots - a.shots)
  return { league: lg, rows }
}
