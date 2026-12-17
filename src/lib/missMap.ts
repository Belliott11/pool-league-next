import { playValues } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { zoneOfShot, ZONES, type ValueZone } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Where misses go, by spot: for each of the value map's seven zones, what happened to a missed 2 or 3 from there: out of bounds (the other
// team's ball), kept by the shooting team (an offensive rebound, or a block that went out off the defense), or lost to the defense (a
// defensive rebound, or no rebounder logged), from epa.ts's `shotEnd`. Every filmed game counts whatever the filters, like Is a 3 worth it?:
// where a ball bounces does not depend on who was on the teams. A shooter's shares lean toward the league's in the same zone by LEAN misses.

export { ZONES }
export type { ValueZone }
export const LEAN = 8
export const MIN_MISSES = 4 // misses in a zone before a shooter's is shown
export const THIN = 10 // italics under this

export interface Shares { out: number; kept: number; lost: number }
export interface MissCell extends Shares { misses: number }
export interface MissRow { id: string; misses: number; zones: Partial<Record<ValueZone, MissCell>> }
export interface MissMap { league: Record<ValueZone, MissCell & { x: number; y: number }>; rows: MissRow[] }

export function leanShares(n: Shares, league: Shares): Shares {
  const total = n.out + n.kept + n.lost
  const f = (k: keyof Shares) => (n[k] + LEAN * league[k]) / (total + LEAN)
  return { out: f("out"), kept: f("kept"), lost: f("lost") }
}

const cache = new WeakMap<PooleanState, MissMap>()

export function missMap(state: PooleanState): MissMap {
  const hit = cache.get(state)
  if (hit) return hit
  type Acc = Shares & { x: number; y: number }
  const blank = (): Acc => ({ out: 0, kept: 0, lost: 0, x: 0, y: 0 })
  const league = Object.fromEntries(ZONES.map((z) => [z, blank()])) as Record<ValueZone, Acc>
  const byPlayer = new Map<string, Partial<Record<ValueZone, Acc>>>()
  for (const p of playValues(state, filmedGames(state).map((g) => g.id))) {
    if (p.kind !== "shot" || p.made || !p.end || p.end === "made") continue
    const z = zoneOfShot(p.points, p.spot)
    if (!z || !p.spot) continue
    const mine = byPlayer.get(p.player) ?? byPlayer.set(p.player, {}).get(p.player)!
    for (const a of [league[z], (mine[z] ??= blank())]) {
      a[p.end]++
      a.x += p.spot.x
      a.y += p.spot.y
    }
  }
  const count = (a: Shares) => a.out + a.kept + a.lost
  const shares = (a: Shares): Shares => {
    const n = count(a)
    return n ? { out: a.out / n, kept: a.kept / n, lost: a.lost / n } : { out: 0, kept: 0, lost: 0 }
  }
  const lg = Object.fromEntries(ZONES.map((z) => {
    const a = league[z]
    const n = count(a)
    return [z, { misses: n, ...shares(a), x: n ? a.x / n : 50, y: n ? a.y / n : 50 }]
  })) as MissMap["league"]
  const rows: MissRow[] = [...byPlayer].map(([id, zs]) => {
    const zones: MissRow["zones"] = {}
    let misses = 0
    for (const z of ZONES) {
      const a = zs[z]
      if (!a) continue
      misses += count(a)
      zones[z] = { misses: count(a), ...leanShares(a, lg[z]) }
    }
    return { id, misses, zones }
  })
  rows.sort((a, b) => b.misses - a.misses)
  const out = { league: lg, rows }
  cache.set(state, out)
  return out
}
