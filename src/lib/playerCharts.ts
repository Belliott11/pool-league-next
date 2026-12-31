import { loadsFor, loadText } from "@/lib/dayLoad"
import { countsForBeatRate } from "@/lib/beatRate"
import { KINDS, kindOf, type Kind } from "@/lib/shotMix"
import { defensiveRating, gameDefenseStats, getGameStats, offensiveRating, playerGameResult, qualifyingGamesForPlayer, shootingStats, type DefenseStats, type ShootingStats } from "@/lib/stats"
import type { PlayRef } from "@/lib/tableCharts"
import type { Game, PlayerGameStats, PooleanState, ScoringEvent } from "@/lib/types"

// The Player page's classic tables as charts (asked 2026-12-31: "Redraw the older panels on Intel's Player page too"). One player's own
// filmed games under the Filters, as the tables had, except the game log, which lists every game.

export const THIN_KIND = 5
export const THIN_PAIR = 5
const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
const made = (e: ScoringEvent) => e.made !== false
const shotsOf = (games: Game[]) => games.flatMap((g) => g.scoringEvents.filter(isShot).map((e) => ({ g, e })))

export interface Tally { shots: number; made: number; points: number; plays: PlayRef[] }
const tally = (): Tally => ({ shots: 0, made: 0, points: 0, plays: [] })
function count(t: Tally, g: Game, e: ScoringEvent) {
  t.shots++
  if (made(e)) { t.made++; t.points += e.points }
  t.plays.push({ game: g.id, event: e.id })
}

export interface KindRow extends Tally { kind: Kind; share: number; league: number | null } // league: points a shot on that kind
/** A player's shots by kind, most taken first, beside what the league scores on the same kind. */
export function shotKinds(state: PooleanState, pid: string): KindRow[] {
  const mine = new Map<Kind, Tally>()
  const all = new Map<Kind, Tally>()
  const add = (m: Map<Kind, Tally>, g: Game, e: ScoringEvent) => { const k = kindOf(e); if (!m.has(k)) m.set(k, tally()); count(m.get(k)!, g, e) }
  for (const { g, e } of shotsOf(qualifyingGamesForPlayer(state, pid))) if (e.scorerId === pid) add(mine, g, e)
  for (const { g, e } of shotsOf(state.games.filter(countsForBeatRate))) add(all, g, e)
  const n = [...mine.values()].reduce((a, t) => a + t.shots, 0)
  return KINDS.flatMap((kind): KindRow[] => {
    const t = mine.get(kind)
    const l = all.get(kind)
    return t ? [{ ...t, kind, share: t.shots / n, league: l ? l.points / l.shots : null }] : []
  }).sort((a, b) => b.shots - a.shots)
}

export interface PairRow extends Tally { id: string | null } // null: nobody was guarding
/** Shots with each opponent: the player shooting on each defender, or guarding each shooter. A double-teamed shot counts for both. */
export function pairs(state: PooleanState, pid: string, side: "scorer" | "defender"): PairRow[] {
  const by = new Map<string | null, Tally>()
  for (const { g, e } of shotsOf(qualifyingGamesForPlayer(state, pid))) {
    const on = e.defenderIds ?? []
    const keys: (string | null)[] = side === "defender" ? (on.includes(pid) ? [e.scorerId] : []) : e.scorerId !== pid ? [] : on.length ? on : [null]
    for (const k of keys) { if (!by.has(k)) by.set(k, tally()); count(by.get(k)!, g, e) }
  }
  return [...by].map(([id, t]) => ({ id, ...t })).sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.shots - a.shots || a.id!.localeCompare(b.id!))
}

export interface SetUp { makes: number; rows: { id: string | null; makes: number; plays: PlayRef[] }[]; share: number; league: number } // id null: nobody passed
/** Who set up a player's makes, and how much of the league's makes come off a pass. */
export function setUpBy(state: PooleanState, pid: string): SetUp | null {
  const by = new Map<string | null, PlayRef[]>()
  for (const { g, e } of shotsOf(qualifyingGamesForPlayer(state, pid)))
    if (e.scorerId === pid && made(e)) by.set(e.assistId ?? null, [...(by.get(e.assistId ?? null) ?? []), { game: g.id, event: e.id }])
  const makes = [...by.values()].reduce((a, p) => a + p.length, 0)
  if (!makes) return null
  const all = shotsOf(state.games.filter(countsForBeatRate)).filter(({ e }) => made(e))
  const rows = [...by].map(([id, plays]) => ({ id, makes: plays.length, plays })).sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.makes - a.makes || a.id!.localeCompare(b.id!))
  return { makes, rows, share: 1 - (by.get(null)?.length ?? 0) / makes, league: all.filter(({ e }) => e.assistId).length / all.length }
}

export const FACED = ["heavy", "medium", "light", "beat", "none"] as const
/** How hard a player's shots were guarded (id null: every shot in the league), in the order of FACED. Shots with no contest logged are left out. */
export function faced(state: PooleanState, pid: string | null): number[] {
  const parts = FACED.map(() => 0)
  const games = pid ? qualifyingGamesForPlayer(state, pid) : state.games.filter(countsForBeatRate)
  for (const { e } of shotsOf(games)) {
    const i = (FACED as readonly string[]).indexOf(e.contestLevel ?? "")
    if ((!pid || e.scorerId === pid) && i >= 0) parts[i]++
  }
  return parts
}

/** Of the shots a player made for themselves, how many were deep heaves. */
export function ownHeaves(state: PooleanState, pid: string): { own: number; heaves: number } {
  const own = shotsOf(qualifyingGamesForPlayer(state, pid)).filter(({ e }) => e.scorerId === pid && e.passerId === "none")
  return { own: own.length, heaves: own.filter(({ e }) => kindOf(e) === "heave").length }
}

export interface LogRow { game: Game; result: "W" | "L" | "T" | null; load: string | null; stats: PlayerGameStats; shooting: ShootingStats; defense: DefenseStats; offense: number; twoWay: number; filmed: boolean; tag: "best" | "rough" | null }
/** Every game a player was in, newest first. Best and rough go to full filmed games only, and only with two to choose from. */
export function gameLog(state: PooleanState, pid: string): LogRow[] {
  const rows = state.games.filter((g) => g.teamA.includes(pid) || g.teamB.includes(pid)).map((game): LogRow => {
    const stats = getGameStats(game, pid)
    const shooting = shootingStats(game, pid)
    const defense = gameDefenseStats(game, pid)
    const load = loadsFor(state, game)?.get(pid)
    const offense = offensiveRating(stats, shooting)
    return { game, result: playerGameResult(game, pid), load: load ? loadText(load) : null, stats, shooting, defense, offense, twoWay: offense + defensiveRating(stats, defense), filmed: game.scoringEvents.length > 0, tag: null }
  })
  const full = rows.filter((r) => r.filmed && !r.game.stoppedEarly).sort((a, b) => b.twoWay - a.twoWay)
  if (full.length > 1 && full[0].twoWay > full.at(-1)!.twoWay) { full[0].tag = "best"; full.at(-1)!.tag = "rough" }
  // Newest first; the games of one night keep the order they were played, last one first.
  const nth = new Map(state.games.map((g, i) => [g.id, i]))
  const order = (r: LogRow) => Number(r.load?.match(/^\d+/)?.[0] ?? 0)
  return rows.sort((a, b) => (b.game.date ?? "").localeCompare(a.game.date ?? "") || order(b) - order(a) || nth.get(b.game.id)! - nth.get(a.game.id)!)
}
