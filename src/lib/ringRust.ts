import { playValues, pointsAdded } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { realSeasonsInOrder, type RealGame } from "@/lib/real"
import { outlierGames } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Ring rust: does a long break show? Each filmed game gets, for each player in it, the days since that player's previous night on record
// (the old site's results and this site's games, so a night counts whether or not it was filmed). The league's points a shot by how long
// the break was, and each player's Points added a game after a long break (LONG days or more) against a short one, leaned toward no
// difference by LEAN games like Do players tire?. Follows the filters the same way: even teams unless imbalanced games are included, and
// each player's own outlier games left out of their line.

export const LONG = 15 // days: a break this long or longer is "long"
export const LEAN = 3
export const OFFSEASON = 61 // days: past this the break is the off-season, kept apart

export type Band = "week" | "two" | "long" | "season"
export const BANDS: { key: Band; label: string }[] = [
  { key: "week", label: "Within a week" },
  { key: "two", label: "8 to 14 days" },
  { key: "long", label: "15 days to 2 months" },
  { key: "season", label: "First game back after the off-season" },
]
export const bandOf = (days: number): Band => (days <= 7 ? "week" : days < LONG ? "two" : days < OFFSEASON ? "long" : "season")

const dayNum = (d: string) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86_400_000)

// Every night each player played, from the old site's results and this site's finished games.
function nightsPlayed(state: PooleanState, old: RealGame[]): Map<string, number[]> {
  const nights = new Map<string, Set<number>>()
  const add = (id: string, date: string) => {
    if (!date) return
    ;(nights.get(id) ?? nights.set(id, new Set()).get(id)!).add(dayNum(date))
  }
  for (const r of old) for (const id of [...r.a, ...r.b]) add(id, r.date)
  for (const g of state.games) if (!g.test && !g.liveInProgress) for (const id of [...g.teamA, ...g.teamB]) add(id, g.date)
  return new Map([...nights].map(([id, s]) => [id, [...s].sort((a, b) => a - b)]))
}

// "<game id>|<player id>" to the days since that player's night before this game's. Missing when there is no earlier night on record.
export function restDays(state: PooleanState, old: RealGame[] = realSeasonsInOrder().flatMap((s) => s.games)): Map<string, number> {
  const nights = nightsPlayed(state, old)
  const out = new Map<string, number>()
  for (const g of state.games) {
    if (g.test || g.liveInProgress || !g.date) continue
    const today = dayNum(g.date)
    for (const id of [...g.teamA, ...g.teamB]) {
      const before = (nights.get(id) ?? []).filter((d) => d < today).at(-1)
      if (before !== undefined) out.set(`${g.id}|${id}`, today - before)
    }
  }
  return out
}

// Days since a player's last night on record, as of a date (for the night preview). Null when they have never played.
export function daysOff(state: PooleanState, id: string, on: string): number | null {
  const last = (nightsPlayed(state, realSeasonsInOrder().flatMap((s) => s.games)).get(id) ?? []).filter((d) => d < dayNum(on)).at(-1)
  return last === undefined ? null : dayNum(on) - last
}

export interface BandRow {
  key: Band
  label: string
  shots: number
  pps: number // points a shot on 2s and 3s
  fg: number
}

export interface PlayerRust {
  id: string
  short: number // Points added a game after a break under LONG days
  long: number // after LONG days or more (the off-season included)
  shortGames: number
  longGames: number
  gap: number // long less short, leaned toward 0 by LEAN games
}

export interface RingRust {
  bands: BandRow[]
  short: { shots: number; pps: number }
  long: { shots: number; pps: number }
  real: boolean // the long-break gap in points a shot is more than twice its standard error
  players: PlayerRust[]
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0)
const varOf = (xs: number[]) => (xs.length > 1 ? xs.reduce((a, x) => a + (x - mean(xs)) ** 2, 0) / (xs.length - 1) : 0)

export function ringRust(state: PooleanState): RingRust {
  const rest = restDays(state)
  const games = filmedGames(state).filter(sizeAllowed)
  const skips = new Map<string, Set<string>>()
  const outOf = (id: string) => skips.get(id) ?? skips.set(id, outlierGames(state, id) ?? new Set()).get(id)!

  const byBand = new Map<Band, number[]>()
  for (const p of playValues(state, games.map((g) => g.id))) {
    if (p.kind !== "shot" || outOf(p.player).has(p.gameId)) continue
    const d = rest.get(`${p.gameId}|${p.player}`)
    if (d === undefined) continue
    const b = bandOf(d)
    ;(byBand.get(b) ?? byBand.set(b, []).get(b)!).push(p.made ? p.points : 0)
  }
  const bands = BANDS.filter((b) => byBand.has(b.key)).map(({ key, label }) => {
    const xs = byBand.get(key)!
    return { key, label, shots: xs.length, pps: mean(xs), fg: xs.filter((x) => x > 0).length / xs.length }
  })
  const shortShots = [...(byBand.get("week") ?? []), ...(byBand.get("two") ?? [])]
  const longShots = [...(byBand.get("long") ?? []), ...(byBand.get("season") ?? [])]
  const se = Math.sqrt((shortShots.length ? varOf(shortShots) / shortShots.length : 0) + (longShots.length ? varOf(longShots) / longShots.length : 0))
  const real = shortShots.length >= 20 && longShots.length >= 20 && se > 0 && Math.abs(mean(longShots) - mean(shortShots)) > 2 * se

  const lines = new Map<string, { short: number[]; long: number[] }>()
  for (const g of games) {
    for (const r of pointsAdded(state, { only: g.id }).rows) {
      const d = rest.get(`${g.id}|${r.id}`)
      if (d === undefined || outOf(r.id).has(g.id)) continue
      const v = lines.get(r.id) ?? lines.set(r.id, { short: [], long: [] }).get(r.id)!
      ;(d >= LONG ? v.long : v.short).push(r.total)
    }
  }
  const players: PlayerRust[] = []
  for (const [id, v] of lines) {
    if (!v.short.length || !v.long.length) continue
    const raw = mean(v.long) - mean(v.short)
    const n = 2 / (1 / v.short.length + 1 / v.long.length)
    players.push({ id, short: mean(v.short), long: mean(v.long), shortGames: v.short.length, longGames: v.long.length, gap: (raw * n) / (n + LEAN) })
  }
  players.sort((a, b) => b.gap - a.gap)
  return { bands, short: { shots: shortShots.length, pps: mean(shortShots) }, long: { shots: longShots.length, pps: mean(longShots) }, real, players }
}
