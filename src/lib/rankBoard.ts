import { playerLine } from "@/lib/nightRecap"
import { realSeasonsInOrder } from "@/lib/real"
import { count } from "@/lib/beatRate"
import { pointsAdded } from "@/lib/epa"
import { countsForPlayer, defensiveRating, isLiveScoreOnly, liveScoreOf, paceOf, gameDefenseStats, getGameStats, offensiveRating, outlierGames, outOfBoundsMisses, shootingStats } from "@/lib/stats"
import { errors, RANGE_Z, type Obs } from "@/lib/closeCall"
import { filters } from "@/lib/filters"
import { PER } from "@/lib/per"
import { winChancePlays } from "@/lib/wpaPlays"
import type { Game, PooleanState } from "@/lib/types"

// The leaderboard (asked 2026-11-29, a friend's note: "filter by season and by thing ranked"): pick a season (the league plays in
// summer, so a season is a year) or all time, pick a stat, see everyone ranked. Wins, games and win rate count every result (the old
// site's list, then this site's games after it); the box-score stats come from filmed games. Rates need a few games or shots to rank,
// and the rest are listed under the line. Every stat follows the Filters menu (since 2026-12-10; before, only the models did).

export type StatKey =
  | "wins" | "winPct" | "games"
  | "ppg" | "fga" | "fgPct" | "efg" | "ts" | "ptsOver" | "twoPct" | "tpm" | "tpPct" | "threeShare"
  | "apg" | "astTov" | "tovpg" | "oobpg"
  | "rpg" | "orpg"
  | "spg" | "bpg" | "stocks" | "stopsPg" | "allowedPerShot"
  | "twoWay" | "offPg" | "defPg" | "pointsAdded" | "winChance" | "clutch2"

export interface StatDef {
  key: StatKey
  label: string
  short: string // the column heading
  group: string // the heading it sits under in the picker
  kind: "count" | "pct" | "rate" | "ratio" | "signed"
  min?: { of: "games" | "filmed" | "fga" | "tpa" | "twoA" | "guarded"; n: number }
  dp?: number // decimals for a signed number, 1 unless set
  low?: true // a smaller number is better (turnovers, points allowed)
  filtered?: true // a model that follows the Filters menu, like its own card (Points added, Win chance added)
}

// Asked 2026-12-10 (Ben): "make the ranked by options more comprehensive and include better stats and more advanced ones".
export const STATS: StatDef[] = [
  { key: "wins", label: "Games won", short: "Wins", group: "Winning", kind: "count" },
  { key: "winPct", label: "Win rate", short: "Win %", group: "Winning", kind: "pct", min: { of: "games", n: 5 } },
  { key: "games", label: "Games played", short: "Games", group: "Winning", kind: "count" },
  { key: "ppg", label: "Points a game", short: "Pts/G", group: "Scoring", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "fga", label: "Shots a game", short: "Shots/G", group: "Scoring", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "fgPct", label: "Shooting %", short: "FG %", group: "Scoring", kind: "pct", min: { of: "fga", n: 20 } },
  { key: "efg", label: "Effective shooting % (3s count 1.5)", short: "eFG %", group: "Scoring", kind: "pct", min: { of: "fga", n: 20 } },
  { key: "ts", label: "True shooting % (with free throws)", short: "TS %", group: "Scoring", kind: "pct", min: { of: "fga", n: 20 } },
  { key: "ptsOver", label: "Points over average a game", short: "Pts over avg/G", group: "Scoring", kind: "signed", min: { of: "filmed", n: 3 } },
  { key: "twoPct", label: "2-point %", short: "2P %", group: "Scoring", kind: "pct", min: { of: "twoA", n: 15 } },
  { key: "tpm", label: "3s made a game", short: "3s/G", group: "Scoring", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "tpPct", label: "3-point %", short: "3P %", group: "Scoring", kind: "pct", min: { of: "tpa", n: 10 } },
  { key: "threeShare", label: "Share of shots that are 3s", short: "3s of shots", group: "Scoring", kind: "pct", min: { of: "fga", n: 20 } },
  // Missed shots ruled out of bounds: no longer counted as turnovers (Ben, 2026-12-18), so shown on their own.
  { key: "oobpg", label: "Fewest misses out of bounds a game", short: "Out/G", group: "Scoring", kind: "rate", min: { of: "filmed", n: 3 }, low: true },
  { key: "apg", label: "Assists a game", short: "Ast/G", group: "Passing", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "astTov", label: "Assists per turnover", short: "Ast/TO", group: "Passing", kind: "ratio", min: { of: "filmed", n: 3 } },
  { key: "tovpg", label: "Fewest turnovers a game", short: "TO/G", group: "Passing", kind: "rate", min: { of: "filmed", n: 3 }, low: true },
  { key: "rpg", label: "Rebounds a game", short: "Reb/G", group: "Rebounding", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "orpg", label: "Offensive rebounds a game", short: "OReb/G", group: "Rebounding", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "spg", label: "Steals a game", short: "Stl/G", group: "Defense", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "bpg", label: "Blocks a game", short: "Blk/G", group: "Defense", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "stocks", label: "Steals and blocks a game", short: "Stl+Blk/G", group: "Defense", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "stopsPg", label: "Stops a game (misses forced)", short: "Stops/G", group: "Defense", kind: "rate", min: { of: "filmed", n: 3 } },
  { key: "allowedPerShot", label: "Fewest points allowed a shot guarded", short: "Pts/shot", group: "Defense", kind: "ratio", min: { of: "guarded", n: 10 }, low: true },
  { key: "twoWay", label: "Two-Way a game", short: "Two-Way/G", group: "Advanced", kind: "signed", min: { of: "filmed", n: 3 } },
  { key: "offPg", label: "Offense a game (Two-Way's attack half)", short: "Off/G", group: "Advanced", kind: "signed", min: { of: "filmed", n: 3 } },
  { key: "defPg", label: "Defense a game (Two-Way's defensive half)", short: "Def/G", group: "Advanced", kind: "signed", min: { of: "filmed", n: 3 } },
  { key: "pointsAdded", label: "Points added a game", short: "Pts added/G", group: "Advanced", kind: "signed", min: { of: "filmed", n: 3 }, filtered: true },
  { key: "winChance", label: "Win chance added a game (points of a win)", short: "Win chance/G", group: "Advanced", kind: "signed", min: { of: "filmed", n: 3 }, filtered: true },
  { key: "clutch2", label: "Clutch squared a game (big moments)", short: "Clutch²/G", group: "Advanced", kind: "signed", min: { of: "filmed", n: 3 }, filtered: true },
]

// The groups in picker order.
export const STAT_GROUPS = [...new Set(STATS.map((s) => s.group))]

// What a stat's minimum counts, in words ("Ranked from 20+ shots").
export function minWords(def: StatDef): string {
  const of = def.min?.of
  return of === "fga" ? "shots" : of === "tpa" ? "3s taken" : of === "twoA" ? "2s taken" : of === "guarded" ? "shots guarded" : of === "filmed" ? "filmed games" : "games"
}

// The line under the board: what it is ranked from and what counts.
export function boardNote(def: StatDef): string {
  const min = def.min ? `Ranked from ${def.min.n}+ ${minWords(def)}. ` : ""
  const from = def.key === "wins" || def.key === "winPct" || def.key === "games"
    ? "Every result on record, following the Filters menu."
    : def.key === "ppg"
      ? "From filmed games and games scored live, following the Filters menu."
      : "From filmed games, following the Filters menu."
  const what = def.key === "ptsOver" ? "Points less what the league's points a shot would make of the same shots. " : ""
  const per = def.kind === "rate" || def.kind === "signed" ? " A game means a normal-length game, so long and short games count by their length." : ""
  return what + min + from + per + (def.low ? " Lower is better." : "")
}

// How a value reads on the board.
export function formatStat(def: StatDef, v: number): string {
  if (def.kind === "pct") return `${Math.round(v * 100)}%`
  if (def.kind === "count") return String(Math.round(v))
  if (def.kind === "ratio") return v.toFixed(2)
  if (def.kind === "signed") {
    const size = Math.abs(v).toFixed(def.dp ?? 1)
    return `${Number(size) === 0 ? "" : v > 0 ? "+" : "-"}${size}` // nothing in front of a number that rounds to zero
  }
  return v.toFixed(1)
}

export interface BoardRow {
  id: string
  value: number
  sample: string // what the number rests on: "12-4", "40 shots"
  qualified: boolean
  se: number | null // how far the number is likely off (closeCall.ts); null for plain counts and when there are too few games to tell
}

export type Acc = {
  w: number; l: number; filmed: number; pts: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number
  ast: number; tov: number; oob: number; reb: number; oreb: number; stl: number; blk: number; two: number; twoN: number; off: number; def: number; pace: number
  stops: number; guarded: number; allowed: number
}
export const blank = (): Acc => ({ w: 0, l: 0, filmed: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, ast: 0, tov: 0, oob: 0, reb: 0, oreb: 0, stl: 0, blk: 0, two: 0, twoN: 0, off: 0, def: 0, pace: 0, stops: 0, guarded: 0, allowed: 0 })

// One filmed game's box-score line added to a player's totals (Which stats mean something, statSignal.ts, uses it too). False when the
// player has no box score in it.
export function addGame(a: Acc, g: Game, id: string): boolean {
  const line = playerLine(g, id)
  if (!line.box) return false
  const sh = shootingStats(g, id)
  const box = getGameStats(g, id)
  const d = gameDefenseStats(g, id)
  a.filmed++
  a.pace += paceOf(g)
  a.pts += line.pts
  a.fgm += sh.fgm
  a.fga += sh.fga
  a.tpm += sh.tpm
  a.tpa += sh.tpa
  a.ftm += sh.ftm
  a.fta += sh.fta
  a.ast += line.ast
  a.tov += line.tov
  a.oob += outOfBoundsMisses(g, id)
  a.reb += line.reb
  a.oreb += box.oreb
  a.stl += line.stl
  a.blk += line.blk
  // Stops as Two-Way counts them: a miss after the shooter got past the defender is not one (stats.ts defensiveRating).
  a.stops += d.stops - d.beatMisses
  a.guarded += d.timesBeaten + d.stops
  a.allowed += d.ptsAllowed
  if (line.twoWay !== null) (a.two += line.twoWay), a.twoN++
  a.off += offensiveRating(box, sh)
  a.def += defensiveRating(box, d)
  return true
}

// A box-score stat's value from a player's totals (the models and the results-only stats are not here). NaN when there is nothing to
// divide by.
export function boxValue(stat: StatKey, a: Acc, leagueRate: number): number {
  const per = (x: number) => (a.pace > 0 ? (x / a.pace) * PER : NaN)
  switch (stat) {
    case "ppg": return per(a.pts)
    case "fga": return per(a.fga)
    case "fgPct": return a.fga ? a.fgm / a.fga : NaN
    case "tpm": return per(a.tpm)
    case "tpPct": return a.tpa ? a.tpm / a.tpa : NaN
    case "efg": return a.fga ? (a.fgm + 0.5 * a.tpm) / a.fga : NaN
    case "ts": return a.fga + a.fta ? a.pts / (2 * (a.fga + 0.44 * a.fta)) : NaN
    case "ptsOver": return a.fga + a.fta ? per(a.pts - (a.fga + 0.44 * a.fta) * leagueRate) : NaN
    case "twoPct": return a.fga - a.tpa ? (a.fgm - a.tpm) / (a.fga - a.tpa) : NaN
    case "threeShare": return a.fga ? a.tpa / a.fga : NaN
    case "apg": return per(a.ast)
    case "astTov": return a.filmed ? (a.tov ? a.ast / a.tov : a.ast) : NaN
    case "tovpg": return per(a.tov)
    case "oobpg": return per(a.oob)
    case "rpg": return per(a.reb)
    case "orpg": return per(a.oreb)
    case "spg": return per(a.stl)
    case "bpg": return per(a.blk)
    case "stocks": return per(a.stl + a.blk)
    case "stopsPg": return per(a.stops)
    case "allowedPerShot": return a.guarded ? a.allowed / a.guarded : NaN
    case "twoWay": return a.twoN ? per(a.two) : NaN
    case "offPg": return per(a.off)
    case "defPg": return per(a.def)
    default: return NaN
  }
}

// One game's part of a box-score stat, as a total over a total (closeCall.ts): summed over a player's games they give boxValue's number.
function boxParts(stat: StatKey, a: Acc, leagueRate: number): Obs {
  const g = a.pace / PER
  switch (stat) {
    case "ppg": return { x: a.pts, w: g }
    case "fga": return { x: a.fga, w: g }
    case "fgPct": return { x: a.fgm, w: a.fga }
    case "tpm": return { x: a.tpm, w: g }
    case "tpPct": return { x: a.tpm, w: a.tpa }
    case "efg": return { x: a.fgm + 0.5 * a.tpm, w: a.fga }
    case "ts": return { x: a.pts, w: 2 * (a.fga + 0.44 * a.fta) }
    case "ptsOver": return { x: a.pts - (a.fga + 0.44 * a.fta) * leagueRate, w: g }
    case "twoPct": return { x: a.fgm - a.tpm, w: a.fga - a.tpa }
    case "threeShare": return { x: a.tpa, w: a.fga }
    case "apg": return { x: a.ast, w: g }
    case "astTov": return { x: a.ast, w: a.tov }
    case "tovpg": return { x: a.tov, w: g }
    case "oobpg": return { x: a.oob, w: g }
    case "rpg": return { x: a.reb, w: g }
    case "orpg": return { x: a.oreb, w: g }
    case "spg": return { x: a.stl, w: g }
    case "bpg": return { x: a.blk, w: g }
    case "stocks": return { x: a.stl + a.blk, w: g }
    case "stopsPg": return { x: a.stops, w: g }
    case "allowedPerShot": return { x: a.allowed, w: a.guarded }
    case "twoWay": return { x: a.two, w: g }
    case "offPg": return { x: a.off, w: g }
    case "defPg": return { x: a.def, w: g }
    default: return { x: NaN, w: 0 }
  }
}

// The likely range of a row's number, in the board's own format ("4.1 to 6.3"), kept to what the stat can be (no share under 0 or over
// 100%, no negative count). Null when there is nothing to say.
export function rangeWords(def: StatDef, r: BoardRow): string | null {
  if (r.se === null) return null
  const low = def.kind === "signed" ? -Infinity : 0
  const high = def.kind === "pct" ? 1 : Infinity
  const at = (v: number) => formatStat(def, Math.min(high, Math.max(low, v)))
  return `${at(r.value - RANGE_Z * r.se)} to ${at(r.value + RANGE_Z * r.se)}`
}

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
  const def = STATS.find((s) => s.key === stat)!
  const results = new Map<string, Obs[]>() // each result, for win rate's range
  const lines = new Map<string, Acc[]>() // each filmed game's line, for the box-score stats' ranges
  const push = <T,>(m: Map<string, T[]>, id: string, v: T) => void (m.get(id) ?? m.set(id, []).get(id)!).push(v)
  const result = (id: string, won: boolean) => {
    won ? get(id).w++ : get(id).l++
    push(results, id, { x: won ? 1 : 0, w: 1 })
  }
  const get = (id: string) => acc.get(id) ?? acc.set(id, blank()).get(id)!

  // Results: the old site's list, then this site's games after its last date (each game once).
  const old = realSeasonsInOrder().flatMap((s) => s.games)
  const cutoff = old.reduce((d, r) => (r.date > d ? r.date : d), "")
  // The Filters menu applies (asked 2026-12-10: "the leaderboard should change with filters"): uneven games count only when they are
  // included, and each player's outlier games are left out of that player's numbers when outliers are off.
  const uneven = filters().imbalanced
  const skips = new Map<string, Set<string> | null>()
  const skipOf = (id: string) => (skips.has(id) ? skips.get(id)! : skips.set(id, outlierGames(state, id)).get(id)!)
  const counts = (g: Game, id: string) => countsForPlayer(g, skipOf(id))
  for (const r of old) {
    if (!inSeason(r.date) || (!uneven && r.a.length !== r.b.length)) continue
    for (const id of r.a) result(id, r.w === "A")
    for (const id of r.b) result(id, r.w === "B")
  }
  const finished = (g: Game) => !g.test && !g.liveInProgress && !!g.date && inSeason(g.date)
  for (const g of state.games) {
    if (!finished(g) || g.date <= cutoff || (g.winner !== "A" && g.winner !== "B")) continue
    for (const id of g.teamA) if (counts(g, id)) result(id, g.winner === "A")
    for (const id of g.teamB) if (counts(g, id)) result(id, g.winner === "B")
  }
  // Box scores: filmed games.
  const scoredOnly = new Set<string>() // players with a game that was only scored live
  for (const g of state.games) {
    if (!finished(g)) continue
    // Points a game also counts a game scored live and not filmed (asked 2026-12-28): who scored is all it needs, and with no trips to
    // measure, the game's length is its points (per.ts).
    if (g.scoringEvents.length === 0) {
      if (stat !== "ppg" || !isLiveScoreOnly(g)) continue
      const pace = liveScoreOf(g, [...g.teamA, ...g.teamB])
      for (const id of [...g.teamA, ...g.teamB]) {
        if (!counts(g, id)) continue
        const line = { ...blank(), filmed: 1, pts: liveScoreOf(g, [id]), pace }
        const a = get(id)
        a.filmed++, (a.pts += line.pts), (a.pace += pace)
        push(lines, id, line)
        scoredOnly.add(id)
      }
      continue
    }
    for (const id of [...g.teamA, ...g.teamB]) {
      if (!counts(g, id)) continue
      const line = blank()
      if (!addGame(line, g, id)) { get(id); continue }
      const a = get(id)
      for (const k of Object.keys(line) as (keyof Acc)[]) a[k] += line[k]
      push(lines, id, line)
    }
  }

  // Points over average (asked 2026-12-13, "a number for points against true shooting"): points less what the same shots would
  // score at the league's points a shot, over the same games (season and filters), free throws at 0.44 of a shot as true shooting has
  // them. The same as 2 x shots x (true shooting less the league's).
  let lp = 0
  let ls = 0
  for (const a of acc.values()) (lp += a.pts), (ls += a.fga + 0.44 * a.fta)
  const leagueRate = ls ? lp / ls : 0

  const ids = new Set(state.players.map((p) => p.id))
  // The models (Points added, win chance added) over the season's games only, worked out only when one of them is picked.
  const model = new Map<string, number>()
  const modelGames = new Map<string, number>() // the games the model counted for them (even teams unless the filters say otherwise)
  const modelObs = new Map<string, Obs[]>()
  if (def.filtered) {
    const seasonState = season === "all" ? state : { ...state, games: state.games.filter((g) => !!g.date && inSeason(g.date)) }
    if (stat === "pointsAdded") {
      for (const r of pointsAdded(seasonState).rows) model.set(r.id, r.perGame), modelGames.set(r.id, r.games)
      for (const g of seasonState.games)
        if (countsForPlayer(g, null) && g.scoringEvents.length > 0)
          for (const r of pointsAdded(state, { only: g.id }).rows) if (counts(g, r.id)) push(modelObs, r.id, { x: r.total, w: r.gamesWorth })
    }
    else {
      const w = winChancePlays(seasonState)
      for (const [id, gs] of w.log) for (const o of gs) push(modelObs, id, { x: stat === "winChance" ? o.total * 100 : o.clutch2, w: o.worth })
      for (const r of w.rows) model.set(r.id, r.gamesWorth > 0 ? (stat === "winChance" ? r.total * 100 : r.clutch2) / r.gamesWorth : NaN), modelGames.set(r.id, r.games)
    }
  }
  const off = def.kind === "count" ? new Map<string, number>()
    : errors(def.filtered ? modelObs : stat === "winPct" ? results : new Map([...lines].map(([id, gs]) => [id, gs.map((a) => boxParts(stat, a, leagueRate))])))
  const rows: BoardRow[] = []
  for (const [id, a] of acc) {
    if (!ids.has(id)) continue
    const games = a.w + a.l
    // Per normal-length game (Ben, 2026-12-18): totals over the average games their filmed games add up to (stats.ts normalGames).
    const value: Partial<Record<StatKey, number>> = {
      wins: a.w,
      winPct: games ? a.w / games : NaN,
      games,
      pointsAdded: model.get(id) ?? NaN,
      winChance: model.get(id) ?? NaN,
      clutch2: model.get(id) ?? NaN,
    }
    const v = stat in value ? value[stat]! : boxValue(stat, a, leagueRate)
    if (!Number.isFinite(v)) continue
    if (def.kind === "count" && v === 0) continue
    // A model leaves a player out when none of their games counts under the filters; nothing to rank then.
    const filmed = def.filtered ? (modelGames.get(id) ?? 0) : a.filmed
    const base = { games, filmed, fga: a.fga, tpa: a.tpa, twoA: a.fga - a.tpa, guarded: a.guarded }
    const qualified = !def.min || base[def.min.of] >= def.min.n
    const sample =
      stat === "wins" || stat === "winPct" || stat === "games"
        ? `${a.w}-${a.l}`
        : stat === "fgPct"
          ? `${a.fgm} of ${a.fga}`
          : stat === "tpPct"
            ? `${a.tpm} of ${a.tpa}`
            : stat === "twoPct"
              ? `${a.fgm - a.tpm} of ${a.fga - a.tpa}`
              : stat === "ptsOver"
                ? `${a.pts} on ${a.fga} ${a.fga === 1 ? "shot" : "shots"}`
              : stat === "efg" || stat === "ts" || stat === "threeShare"
                  ? `${a.fga} shots`
                  : stat === "allowedPerShot"
                    ? `${count(a.guarded)} shots guarded`
                    : stat === "astTov"
                      ? `${a.ast} to ${a.tov}`
                      : `${filmed} ${scoredOnly.has(id) ? "scored" : "filmed"} ${filmed === 1 ? "game" : "games"}`
    rows.push({ id, value: v, sample, qualified, se: off.get(id) ?? null })
  }
  const sign = def.low ? -1 : 1
  return rows.sort((x, y) => Number(y.qualified) - Number(x.qualified) || sign * (y.value - x.value) || x.id.localeCompare(y.id))
}
