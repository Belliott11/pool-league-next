import { computeLeagueZonePointsPerAttempt, computeXptsCombos, xptsForShot } from "@/lib/legacy-core"
import { computeLeaderboard, getGameStats, qualifyingGamesForPlayer } from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Six of the classic Stats tables as charts (asked 2026-12-31: "I like the non table charts better", then "redraw all seven"; the seventh,
// turnovers recomputed, joined How the ball gets lost). Each player's own games under the Filters, as the tables had. `plays` are the
// events a row counted, so a tap can open the film.

export interface PlayRef { game: string; event: string }
/** One bar split in parts. `share` is the number the row is ranked by; the league's row (id null) comes first. */
export interface SplitRow { id: string | null; parts: number[]; n: number; share: number; thin: boolean; plays: PlayRef[] }

export const THIN_MISSES = 10
export const THIN_CONTESTS = 10
export const THIN_PLAYS = 15
export const THIN_SHOTS = 15
export const MIN_SHOTS = 5
export const THIN_CHANCES = 60
export const THIN_GAMES = 3
export const PER = 10 // shot making is points every ten shots

const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
const LOST = new Set(["badPass", "lostHandle", "decisionError", "driveError"]) // lost it themselves, so not a strip
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

// Most of `share` first, players with too little to go on last, the league's own row on top.
function split(state: PooleanState, thinUnder: number, share: (parts: number[]) => number, count: (g: Game, id: string, add: (part: number, event: string) => void) => void, size: number): SplitRow[] {
  const rows = state.players.flatMap((p): SplitRow[] => {
    const parts = Array<number>(size).fill(0)
    const plays: PlayRef[] = []
    for (const g of qualifyingGamesForPlayer(state, p.id)) count(g, p.id, (part, event) => { parts[part]++; plays.push({ game: g.id, event }) })
    const n = sum(parts)
    return n ? [{ id: p.id, parts, n, share: share(parts), thin: n < thinUnder, plays }] : []
  })
  if (!rows.length) return []
  rows.sort((a, b) => Number(a.thin) - Number(b.thin) || b.share - a.share || b.n - a.n || a.id!.localeCompare(b.id!))
  const all = Array.from({ length: size }, (_, i) => sum(rows.map((r) => r.parts[i])))
  return [{ id: null, parts: all, n: sum(all), share: share(all), thin: false, plays: [] }, ...rows]
}

/** Misses that went out of bounds, and misses that stayed in. */
export const missesOut = (state: PooleanState) =>
  split(state, THIN_MISSES, ([out, stayed]) => out / (out + stayed), (g, id, add) => {
    for (const e of g.scoringEvents) if (e.scorerId === id && isShot(e) && e.made === false) add(e.turnoverEventId ? 0 : 1, e.id)
  }, 2)

/** Shots guarded by how hard: heavy, medium, light, got beat. Ranked by medium and heavy together. */
const LEVELS = ["heavy", "medium", "light", "beat"]
export const contests = (state: PooleanState) =>
  split(state, THIN_CONTESTS, (p) => (p[0] + p[1]) / sum(p), (g, id, add) => {
    for (const e of g.scoringEvents) {
      const level = LEVELS.indexOf(e.contestLevel ?? "")
      if (isShot(e) && level >= 0 && (e.defenderIds ?? []).includes(id)) add(level, e.id)
    }
  }, LEVELS.length)

/** "10 heavy, 4 medium, beaten twice.": a contests row's exact numbers. */
export function contestWords(parts: number[]): string {
  const beat = parts[3]
  const said = ["heavy", "medium", "light"].flatMap((w, i) => (parts[i] ? [`${parts[i]} ${w}`] : []))
  if (beat) said.push(`beaten ${beat === 1 ? "once" : beat === 2 ? "twice" : `${beat} times`}`)
  const line = said.join(", ")
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}.`
}

export interface SelfRow extends SplitRow { points: number; each: number | null }
/** What a player did with the ball: a shot they made for themselves, one off a pass, or lost it without being stripped. `each` is points a
 *  try on their own, a lost ball counting as a try. Ranked by the share on their own. */
export function selfMade(state: PooleanState): SelfRow[] {
  const points = new Map<string | null, number>([[null, 0]])
  const rows = split(state, THIN_PLAYS, (p) => (p[0] + p[1]) / sum(p), (g, id, add) => {
    for (const e of g.scoringEvents) {
      if (e.scorerId !== id || !isShot(e) || !e.passerId) continue
      const own = e.passerId === "none"
      add(own ? 0 : 2, e.id)
      if (own && e.made !== false) for (const k of [id, null]) points.set(k, (points.get(k) ?? 0) + e.points)
    }
    for (const t of g.turnoverEvents) if (t.playerId === id && !t.missEventId && LOST.has(t.turnoverType ?? "")) add(1, t.id)
  }, 3)
  return rows.map((r) => ({ ...r, points: points.get(r.id) ?? 0, each: r.parts[0] + r.parts[1] ? (points.get(r.id) ?? 0) / (r.parts[0] + r.parts[1]) : null }))
}

export interface MakingRow { id: string; shots: number; points: number; worth: number; added: number; per: number; thin: boolean; plays: PlayRef[] }
/** Points scored against what the same shots are usually worth (the classic layer's xPTS: spot, kind of shot and contest together). */
export function shotMaking(state: PooleanState): MakingRow[] {
  const combos = computeXptsCombos()
  const zones = computeLeagueZonePointsPerAttempt()
  return state.players.flatMap((p): MakingRow[] => {
    let points = 0
    let worth = 0
    const plays: PlayRef[] = []
    for (const g of qualifyingGamesForPlayer(state, p.id)) for (const e of g.scoringEvents) {
      if (e.scorerId !== p.id) continue
      const x = (xptsForShot as unknown as (e: ScoringEvent, c: unknown, z: unknown) => number | null)(e, combos, zones)
      if (x === null) continue
      worth += x
      if (e.made !== false) points += e.points
      plays.push({ game: g.id, event: e.id })
    }
    const shots = plays.length
    return shots < MIN_SHOTS ? [] : [{ id: p.id, shots, points, worth, added: points - worth, per: ((points - worth) / shots) * PER, thin: shots < THIN_SHOTS, plays }]
  }).sort((a, b) => Number(a.thin) - Number(b.thin) || b.per - a.per)
}

export interface BoardRow { id: string; won: number; chances: number; rate: number; even: number; thin: boolean }
/** Rebounds won out of every missed shot in their games, against an even share: what they would have if everyone in the water got the same
 *  number (so two on two is not compared with three on three). A miss nobody rebounded counts as a chance for both numbers. */
export function boards(state: PooleanState): BoardRow[] {
  return state.players.flatMap((p): BoardRow[] => {
    let won = 0
    let chances = 0
    let even = 0
    for (const g of qualifyingGamesForPlayer(state, p.id)) {
      const got = (id: string) => { const s = getGameStats(g, id); return s.oreb + s.dreb }
      const all = [...g.teamA, ...g.teamB]
      won += got(p.id)
      even += sum(all.map(got)) / all.length
      chances += g.scoringEvents.filter((e) => isShot(e) && e.made === false).length
    }
    return chances < MIN_SHOTS ? [] : [{ id: p.id, won, chances, rate: won / chances, even: even / chances, thin: chances < THIN_CHANCES }]
  }).sort((a, b) => Number(a.thin) - Number(b.thin) || b.rate - b.even - (a.rate - a.even))
}

export interface CompanyRow { id: string; games: number; mates: number; foes: number; thin: boolean }
export interface Company { rows: CompanyRow[]; midMates: number; midFoes: number }
/** Who a player has been in the water with: their teammates' average Two-Way a game, and the other team's. */
export function company(state: PooleanState): Company {
  const level = new Map(computeLeaderboard(state).filter((r) => r.gp > 0).map((r) => [r.player.id, r.twoWayPer25]))
  const rows = state.players.flatMap((p): CompanyRow[] => {
    const mates: number[] = []
    const foes: number[] = []
    const games = qualifyingGamesForPlayer(state, p.id)
    for (const g of games) for (const team of [g.teamA, g.teamB]) for (const id of team) {
      const v = level.get(id)
      if (id !== p.id && v !== undefined) (team.includes(p.id) ? mates : foes).push(v)
    }
    return mates.length && foes.length ? [{ id: p.id, games: games.length, mates: sum(mates) / mates.length, foes: sum(foes) / foes.length, thin: games.length < THIN_GAMES }] : []
  }).sort((a, b) => a.mates - a.foes - (b.mates - b.foes))
  const mid = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0 }
  return { rows, midMates: mid(rows.map((r) => r.mates)), midFoes: mid(rows.map((r) => r.foes)) }
}

/** Whole-number marks inside a scale, every 1 or every 2 so there are never more than a few. */
export function ticksIn(lo: number, hi: number): number[] {
  const step = hi - lo > 5 ? 2 : 1
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v || 0)
  return out
}
