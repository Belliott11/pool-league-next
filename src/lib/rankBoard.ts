import { playerLine } from "@/lib/nightRecap"
import { realSeasonsInOrder } from "@/lib/real"
import { shootingStats } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// The leaderboard (asked 2026-11-29, a friend's note: "filter by season and by thing ranked"): pick a season (the league plays in
// summer, so a season is a year) or all time, pick a stat, see everyone ranked. Wins, games and win rate count every result (the old
// site's list, then this site's games after it); the box-score stats come from filmed games. Rates need a few games or shots to rank,
// and the rest are listed under the line. Every game counts here whatever the filters, so it is plain to read.

export type StatKey = "wins" | "winPct" | "games" | "ppg" | "pts" | "fga" | "fgPct" | "tpm" | "tpPct" | "apg" | "rpg" | "stocks" | "twoWay"

export interface StatDef {
  key: StatKey
  label: string
  short: string // the column heading
  kind: "count" | "pct" | "rate"
  min?: { of: "games" | "filmed" | "fga" | "tpa"; n: number }
}

export const STATS: StatDef[] = [
  { key: "wins", label: "Games won", short: "Wins", kind: "count" },
  { key: "winPct", label: "Win rate", short: "Win %", kind: "pct", min: { of: "games", n: 5 } },
  { key: "games", label: "Games played", short: "Games", kind: "count" },
  { key: "ppg", label: "Points a game", short: "Pts/G", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "pts", label: "Points", short: "Pts", kind: "count" },
  { key: "fga", label: "Shots", short: "Shots", kind: "count" },
  { key: "fgPct", label: "Shooting %", short: "FG %", kind: "pct", min: { of: "fga", n: 20 } },
  { key: "tpm", label: "3s made", short: "3s", kind: "count" },
  { key: "tpPct", label: "3-point %", short: "3P %", kind: "pct", min: { of: "tpa", n: 10 } },
  { key: "apg", label: "Assists a game", short: "Ast/G", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "rpg", label: "Rebounds a game", short: "Reb/G", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "stocks", label: "Steals and blocks a game", short: "Stl+Blk/G", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "twoWay", label: "Two-Way a game", short: "Two-Way/G", kind: "rate", min: { of: "filmed", n: 3 } },
]

export interface BoardRow {
  id: string
  value: number
  sample: string // what the number rests on: "12-4", "40 shots"
  qualified: boolean
}

type Acc = { w: number; l: number; filmed: number; pts: number; fgm: number; fga: number; tpm: number; tpa: number; ast: number; reb: number; stocks: number; two: number; twoN: number }

const yearOf = (date: string) => date.slice(0, 4)

// The seasons there are results for, newest first.
export function boardSeasons(state: PooleanState): string[] {
  const years = new Set<string>()
  for (const s of realSeasonsInOrder()) for (const g of s.games) years.add(yearOf(g.date))
  for (const g of state.games) if (g.date && !g.test && !g.liveInProgress) years.add(yearOf(g.date))
  return [...years].filter(Boolean).sort().reverse()
}

export function rankBoard(state: PooleanState, stat: StatKey, season: string | "all"): BoardRow[] {
  const inSeason = (date: string) => season === "all" || yearOf(date) === season
  const acc = new Map<string, Acc>()
  const get = (id: string) => acc.get(id) ?? acc.set(id, { w: 0, l: 0, filmed: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ast: 0, reb: 0, stocks: 0, two: 0, twoN: 0 }).get(id)!

  // Results: the old site's list, then this site's games after its last date (each game once).
  const old = realSeasonsInOrder().flatMap((s) => s.games)
  const cutoff = old.reduce((d, r) => (r.date > d ? r.date : d), "")
  for (const r of old) {
    if (!inSeason(r.date)) continue
    for (const id of r.a) r.w === "A" ? get(id).w++ : get(id).l++
    for (const id of r.b) r.w === "B" ? get(id).w++ : get(id).l++
  }
  const finished = (g: Game) => !g.test && !g.liveInProgress && !!g.date && inSeason(g.date)
  for (const g of state.games) {
    if (!finished(g) || g.date <= cutoff || (g.winner !== "A" && g.winner !== "B")) continue
    for (const id of g.teamA) g.winner === "A" ? get(id).w++ : get(id).l++
    for (const id of g.teamB) g.winner === "B" ? get(id).w++ : get(id).l++
  }
  // Box scores: filmed games.
  for (const g of state.games) {
    if (!finished(g) || g.scoringEvents.length === 0) continue
    for (const id of [...g.teamA, ...g.teamB]) {
      const line = playerLine(g, id)
      if (!line.box) continue
      const sh = shootingStats(g, id)
      const a = get(id)
      a.filmed++
      a.pts += line.pts
      a.fgm += sh.fgm
      a.fga += sh.fga
      a.tpm += sh.tpm
      a.tpa += sh.tpa
      a.ast += line.ast
      a.reb += line.reb
      a.stocks += line.stl + line.blk
      if (line.twoWay !== null) (a.two += line.twoWay), a.twoN++
    }
  }

  const def = STATS.find((s) => s.key === stat)!
  const ids = new Set(state.players.map((p) => p.id))
  const rows: BoardRow[] = []
  for (const [id, a] of acc) {
    if (!ids.has(id)) continue
    const games = a.w + a.l
    const per = (x: number) => (a.filmed ? x / a.filmed : NaN)
    const value: Record<StatKey, number> = {
      wins: a.w,
      winPct: games ? a.w / games : NaN,
      games,
      ppg: per(a.pts),
      pts: a.pts,
      fga: a.fga,
      fgPct: a.fga ? a.fgm / a.fga : NaN,
      tpm: a.tpm,
      tpPct: a.tpa ? a.tpm / a.tpa : NaN,
      apg: per(a.ast),
      rpg: per(a.reb),
      stocks: per(a.stocks),
      twoWay: a.twoN ? a.two / a.twoN : NaN,
    }
    const v = value[stat]
    if (!Number.isFinite(v)) continue
    if (def.kind === "count" && v === 0) continue
    const base = { games, filmed: a.filmed, fga: a.fga, tpa: a.tpa }
    const qualified = !def.min || base[def.min.of] >= def.min.n
    const sample =
      stat === "wins" || stat === "winPct" || stat === "games"
        ? `${a.w}-${a.l}`
        : stat === "fgPct"
          ? `${a.fgm} of ${a.fga}`
          : stat === "tpPct"
            ? `${a.tpm} of ${a.tpa}`
            : `${a.filmed} filmed ${a.filmed === 1 ? "game" : "games"}`
    rows.push({ id, value: v, sample, qualified })
  }
  return rows.sort((x, y) => Number(y.qualified) - Number(x.qualified) || y.value - x.value || x.id.localeCompare(y.id))
}
