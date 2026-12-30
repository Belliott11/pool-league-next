import { signed } from "@/lib/format"
import { netRating } from "@/lib/netRating"
import { defenseTable, MIN_RANK_SHOTS } from "@/lib/playerDefense"
import { boardSeasons, formatStat, rankBoard, STATS, type StatKey } from "@/lib/rankBoard"
import type { PooleanState } from "@/lib/types"

// Where everyone ranks (asked 2026-12-30): a line a player down sixteen stats, first place at the left, so an all-round player runs straight
// and a specialist zigzags. The box score, then the advanced stats (asked the same day: "Add points added and the other advanced stats").
// The same numbers and minimums as the Leaderboard over one summer (net rating is its own card's, with the Leaderboard's 3 filmed games;
// points saved is Who stops whom's, in place of stops a game, which mostly counted who guards the most shots: Ben, 2026-12-30);
// players who meet the minimum in MIN_STATS of them, ranked among themselves, equal numbers sharing a place. A stat they fall short in is a
// gap (null).

export type LadderKey = StatKey | "net" | "saved"
export interface LadderStat { key: LadderKey; name: string; group: "Box score" | "Advanced" }

export const LADDER: LadderStat[] = [
  ...([["winPct", "Win rate"], ["ppg", "Points"], ["ts", "True shooting"], ["apg", "Assists"], ["tovpg", "Ball care"], ["rpg", "Rebounds"], ["stocks", "Steals, blocks"]] as const)
    .map(([key, name]) => ({ key, name, group: "Box score" as const })),
  ...([["twoWay", "Two-Way"], ["offPg", "Offense"], ["defPg", "Defense"], ["saved", "Points saved"], ["pointsAdded", "Points added"], ["ptsOver", "Pts over avg"], ["winChance", "Win chance"], ["clutch2", "Clutch squared"], ["net", "Net rating"]] as const)
    .map(([key, name]) => ({ key, name, group: "Advanced" as const })),
]
export const MIN_PLAYERS = 4
export const MIN_STATS = 12
const NET_GAMES = 3

export interface LadderRow { id: string; places: (number | null)[]; values: (number | null)[]; avg: number; spread: number } // spread: worst place less best
export interface Ladder { season: string; rows: LadderRow[] }

const defOf = (key: LadderKey) => STATS.find((s) => s.key === key)
/** A stat's full name, and one of its numbers as the Leaderboard writes it. */
export const ladderLabel = (s: LadderStat): string => defOf(s.key)?.label ?? (s.key === "saved" ? "Points saved per 10 shots guarded, adjusted for the shooter" : "Net rating, points per 10 trips")
export const ladderValue = (s: LadderStat, v: number): string => { const d = defOf(s.key); return d ? formatStat(d, v) : signed(v, 1) }

/** A stat's name inside a sentence. */
export const ladderSay = (s: LadderStat): string =>
  s.key === "twoWay" ? s.name : s.key === "ptsOver" ? "points over average" : s.key === "stocks" ? "steals and blocks" : s.name.toLowerCase()

function board(state: PooleanState, key: LadderKey, year: string): Map<string, number> {
  if (key === "net" || key === "saved") {
    const season = { ...state, games: state.games.filter((g) => g.date?.startsWith(year)) }
    return key === "net"
      ? new Map(netRating(season, NET_GAMES).rows.map((r) => [r.id, r.net]))
      : new Map(defenseTable(season).defenders.filter((d) => d.shots >= MIN_RANK_SHOTS).map((d) => [d.id, d.adjusted10]))
  }
  return new Map(rankBoard(state, key, year).filter((r) => r.qualified && Number.isFinite(r.value)).map((r) => [r.id, r.value]))
}

export function rankLadder(state: PooleanState, season?: string): Ladder | null {
  const year = season ?? boardSeasons(state)[0]
  if (!year) return null
  const boards = LADDER.map((s) => board(state, s.key, year))
  const ids = [...new Set(boards.flatMap((b) => [...b.keys()]))].filter((id) => boards.filter((b) => b.has(id)).length >= MIN_STATS)
  if (ids.length < MIN_PLAYERS) return null
  const rows = ids.map((id): LadderRow => {
    const values = boards.map((b) => b.get(id) ?? null)
    const places = values.map((v, i) => {
      if (v === null) return null
      const low = defOf(LADDER[i].key)?.low
      return 1 + ids.filter((x) => boards[i].has(x) && (low ? boards[i].get(x)! < v : boards[i].get(x)! > v)).length
    })
    const got = places.filter((x): x is number => x !== null)
    return { id, places, values, avg: got.reduce((a, b) => a + b, 0) / got.length, spread: Math.max(...got) - Math.min(...got) }
  })
  return { season: year, rows: rows.sort((a, b) => a.avg - b.avg || a.id.localeCompare(b.id)) }
}
