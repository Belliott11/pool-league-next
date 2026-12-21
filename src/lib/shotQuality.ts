import { normalGames, qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState, ScoringEvent } from "@/lib/types"

// Shot choice and shot making (asked 2026-12-16). Every 2 and 3 gets the points the league scores on that kind of shot: its value (2 or 3),
// for a 2 whether it was close to the rim (a dunk, or within CLOSE of it), and how it was guarded (open, medium, heavy or untagged). Each
// kind leans on the wider one by LEAN shots (the cell on its band, the band on all 2s or 3s), so a kind with few shots stays near its
// family. A player's points a game then split in two: shot choice, the expected points of the shots they took against as many of the
// league's average shot, and shot making, what they scored against those expected points. The two add back to Points over average on
// 2s and 3s (free throws are left out). Over each player's games under the current filters, like Scoring when guarded.

export const CLOSE = 30 // the film room's close range: distance from the rim on the shot map
export const LEAN = 10
export const MIN_SHOTS = 20
export const THIN = 40 // fewer shots than this is an early read (italics)

type Shot = Pick<ScoringEvent, "points" | "contestLevel" | "shotLocation"> & { shotType?: string | null }

export interface Rates { value: Record<string, number>; band: Record<string, number>; cell: Record<string, number> }
// Shot choice by night (asked 2026-12-21): each player's filmed nights in order, the first half against the second half (the middle night
// of an odd count in neither), and the expected points a shot of the shots they took in each. Up means better shots lately. Each half needs
// MIN_HALF shots, else null.
export const MIN_HALF = 8
export interface Half { nights: number; shots: number; xpps: number }
export interface QualityRow { id: string; name: string; games: number; shots: number; points: number; pps: number; xpps: number; choice: number; making: number; thin: boolean; early: Half | null; late: Half | null }
export interface ShotQuality { rows: QualityRow[]; league: { shots: number; points: number; pps: number }; rates: Rates }

const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
const bandOf = (e: Shot) => {
  if (e.points === 3) return "3"
  if (e.shotType === "dunk") return "2|close"
  if (!e.shotLocation) return "2|?"
  return Math.hypot(e.shotLocation.x - 50, e.shotLocation.y) <= CLOSE ? "2|close" : "2|far"
}
const guardOf = (e: Shot) => {
  const l = e.contestLevel ?? ""
  return ["none", "light", "beat"].includes(l) ? "open" : l === "medium" || l === "heavy" ? l : "?"
}
const made = (e: ScoringEvent) => (e.made !== false ? e.points : 0)

function fitRates(shots: ScoringEvent[]): Rates {
  const sum = (key: (e: ScoringEvent) => string) => {
    const m = new Map<string, { n: number; pts: number }>()
    for (const e of shots) { const k = key(e); const s = m.get(k) ?? { n: 0, pts: 0 }; s.n++; s.pts += made(e); m.set(k, s) }
    return m
  }
  const value: Record<string, number> = { "2": 1, "3": 1 }
  for (const [k, s] of sum((e) => String(e.points))) value[k] = s.pts / s.n
  const band: Record<string, number> = {}
  for (const [k, s] of sum(bandOf)) band[k] = (s.pts + LEAN * value[k[0]]) / (s.n + LEAN)
  const cell: Record<string, number> = {}
  for (const [k, s] of sum((e) => `${bandOf(e)}|${guardOf(e)}`)) { const b = k.slice(0, k.lastIndexOf("|")); cell[k] = (s.pts + LEAN * (band[b] ?? value[b[0]])) / (s.n + LEAN) }
  return { value, band, cell }
}

/** The league's expected points for one shot under the rates in `q`. */
export function shotValue(q: Pick<ShotQuality, "rates">, e: Shot): number {
  const b = bandOf(e)
  return q.rates.cell[`${b}|${guardOf(e)}`] ?? q.rates.band[b] ?? q.rates.value[String(e.points)] ?? e.points / 2
}

export function shotQuality(state: PooleanState): ShotQuality {
  const per = state.players.map((p) => {
    const games = qualifyingGamesForPlayer(state, p.id)
    const mine = (g: (typeof games)[number]) => g.scoringEvents.filter((e) => e.scorerId === p.id && isShot(e))
    const nights = [...new Set(games.map((g) => g.date))].sort()
    const half = Math.floor(nights.length / 2)
    const of = (ds: string[]) => ({ nights: ds.length, shots: games.filter((g) => ds.includes(g.date)).flatMap(mine) })
    return { p, games: games.length, worth: normalGames(games), shots: games.flatMap(mine), halves: half ? [of(nights.slice(0, half)), of(nights.slice(nights.length - half))] : null }
  })
  const all = per.flatMap((r) => r.shots)
  const points = all.reduce((n, e) => n + made(e), 0)
  const league = { shots: all.length, points, pps: all.length ? points / all.length : 0 }
  const q = { rates: fitRates(all) }
  const rows = per
    .filter((r) => r.shots.length >= MIN_SHOTS && r.games > 0)
    .map(({ p, games, worth, shots, halves }) => {
      const pts = shots.reduce((n, e) => n + made(e), 0)
      const x = shots.reduce((n, e) => n + shotValue(q, e), 0)
      const halfOf = (h: { nights: number; shots: ScoringEvent[] } | undefined): Half | null =>
        h && h.shots.length >= MIN_HALF ? { nights: h.nights, shots: h.shots.length, xpps: h.shots.reduce((n, e) => n + shotValue(q, e), 0) / h.shots.length } : null
      return {
        id: p.id, name: p.name, games, shots: shots.length, points: pts,
        pps: pts / shots.length, xpps: x / shots.length,
        // Per normal-length game (stats.ts normalGames).
        choice: (x - shots.length * league.pps) / worth,
        making: (pts - x) / worth,
        thin: shots.length < THIN,
        early: halfOf(halves?.[0]),
        late: halfOf(halves?.[1]),
      }
    })
    .sort((a, b) => b.choice + b.making - (a.choice + a.making))
  return { rows, league, rates: q.rates }
}
