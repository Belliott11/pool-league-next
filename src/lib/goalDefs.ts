import { nightOrder } from "@/lib/fatigue"
import { allResults, oldGames } from "@/lib/hallOfFame"
import { playerLine } from "@/lib/nightRecap"
import { isCloseShot } from "@/lib/scouting"
import { gameDefenseStats, getGameStats, normalGames, outOfBoundsMisses, playerGameResult, shootingStats } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// Summer goals (the part with no database, so Poolean's copy runs it too): each player picks up to five goals for a season on their own phone (supabase/goals.sql), and their Player page shows how
// close they are, worked out from that season's games. Averages and rates need a few games or shots first (MIN), so one night does not
// read as done. A season is its calendar year: the opening night's when one is set, else this year.
// A new kind goes in three places: here, the list in supabase/goals.sql, and GOAL_KINDS in Poolean's web/pb_hooks/poolean_lib.js.
export type GoalKind =
  | "ppg" | "totalPts" | "gamePts"
  | "threePct" | "twoPct" | "closePct" | "ts" | "threes" | "gameThrees" | "oobpg"
  | "apg" | "gameAst" | "tovpg" | "cleanGames"
  | "rpg" | "orpg" | "gameReb"
  | "stocks" | "stopsPg"
  | "twoWay" | "winPct" | "wins" | "streak"
  | "games" | "nights"

export interface GoalDef {
  kind: GoalKind
  name: string // in the picker
  group: string // its heading in the picker
  label: (t: number) => string
  step: number
  pct?: boolean // the target is a percentage
  low?: boolean // reached by staying at or under the target (turnovers)
  total?: boolean // adds up over the summer, so it starts at 0 and needs no sample
  best?: boolean // one game's mark (or one run of wins): the best so far
  of?: "shots" // what the sample counts, when it is not games
  min: number // games (or shots, for percentages) before it can count as reached
  // The player's number so far, and how much of a sample it rests on. The games come in the order they were played.
  value: (games: Game[], pid: string) => { value: number | null; n: number }
  // The same from win and loss results alone, oldest first, for the goals that need no film: last summer's number counts every result.
  results?: (rs: { date: string; won: boolean }[]) => number | null
}

type Line = ReturnType<typeof playerLine>
const played = (games: Game[], pid: string) => games.filter((g) => g.teamA.includes(pid) || g.teamB.includes(pid))
const filmed = (games: Game[], pid: string) => played(games, pid).filter((g) => g.scoringEvents.length > 0)
const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
// "A game" is a normal-length game, as everywhere else (stats.ts normalGames), so a goal reads the same as the Leaderboard.
const perGame = (f: (g: Game, pid: string) => number) => (games: Game[], pid: string) => {
  const gs = filmed(games, pid)
  const length = normalGames(gs)
  return { value: length > 0 ? sum(gs, (g) => f(g, pid)) / length : null, n: gs.length }
}
const line = (f: (l: Line) => number) => (g: Game, pid: string) => f(playerLine(g, pid))
const share = (f: (g: Game, pid: string) => { made: number; taken: number }) => (games: Game[], pid: string) => {
  const all = filmed(games, pid).map((g) => f(g, pid))
  const taken = sum(all, (x) => x.taken)
  return { value: taken ? (sum(all, (x) => x.made) / taken) * 100 : null, n: taken }
}
const most = (from: typeof played, f: (l: Line) => number) => (games: Game[], pid: string) => {
  const gs = from(games, pid)
  return { value: gs.length ? Math.max(...gs.map((g) => f(playerLine(g, pid)))) : null, n: gs.length }
}
const total = (from: typeof played, f: (g: Game, pid: string) => number) => (games: Game[], pid: string) => {
  const gs = from(games, pid)
  return { value: sum(gs, (g) => f(g, pid)), n: gs.length }
}
const wins = (rs: { won: boolean }[]) => rs.filter((r) => r.won).length
const longest = (won: boolean[]) => {
  let run = 0
  return won.reduce((b, w) => Math.max(b, (run = w ? run + 1 : 0)), 0)
}
const some = (one: string, many = `${one}s`) => (t: number) => `${t} ${t === 1 ? one : many}`

const inOne = (what: string) => (t: number) => `${/^(8|11$|18$)/.test(String(t)) ? "An" : "A"} ${t}-${what} game`

// In picker order, each group together.
export const GOALS: GoalDef[] = [
  { kind: "ppg", group: "Scoring", name: "Points a game", label: (t) => `${some("point")(t)} a game`, step: 0.5, min: 3, value: perGame(line((l) => l.pts)) },
  { kind: "totalPts", group: "Scoring", name: "Points all summer", label: (t) => `${some("point")(t)} this summer`, step: 5, total: true, min: 0, value: total(played, line((l) => l.pts)) },
  { kind: "gamePts", group: "Scoring", name: "Points in one game", label: inOne("point"), step: 1, best: true, min: 1, value: most(played, (l) => l.pts) },

  { kind: "threePct", group: "Shooting", name: "Percent from 3", label: (t) => `${t}% from 3`, step: 1, pct: true, of: "shots", min: 15, value: share((g, p) => { const s = shootingStats(g, p); return { made: s.tpm, taken: s.tpa } }) },
  { kind: "twoPct", group: "Shooting", name: "Percent on 2s", label: (t) => `${t}% on 2s`, step: 1, pct: true, of: "shots", min: 15, value: share((g, p) => { const s = shootingStats(g, p); return { made: s.fgm - s.tpm, taken: s.fga - s.tpa } }) },
  {
    kind: "closePct", group: "Shooting", name: "Percent on close shots", label: (t) => `${t}% on close shots`, step: 1, pct: true, of: "shots", min: 10,
    value: share((g, p) => { const shots = g.scoringEvents.filter((e) => e.scorerId === p && isCloseShot(e)); return { made: shots.filter((e) => e.made !== false).length, taken: shots.length } }),
  },
  {
    kind: "ts", group: "Shooting", name: "True shooting percent", label: (t) => `${t}% true shooting`, step: 1, pct: true, of: "shots", min: 20,
    value: (games, p) => {
      const all = filmed(games, p).map((g) => ({ pts: playerLine(g, p).pts, ...shootingStats(g, p) }))
      const fga = sum(all, (s) => s.fga)
      const tsa = fga + 0.44 * sum(all, (s) => s.fta)
      return { value: tsa ? (sum(all, (s) => s.pts) / (2 * tsa)) * 100 : null, n: fga }
    },
  },
  { kind: "threes", group: "Shooting", name: "3s made all summer", label: (t) => `${some("3")(t)} made this summer`, step: 1, total: true, min: 0, value: total(filmed, line((l) => l.tpm)) },
  { kind: "gameThrees", group: "Shooting", name: "3s made in one game", label: (t) => `${some("3")(t)} in a game`, step: 1, best: true, min: 1, value: most(filmed, (l) => l.tpm) },
  { kind: "oobpg", group: "Shooting", name: "Misses out of bounds a game, at most", label: (t) => `${t} or fewer misses out of bounds a game`, step: 0.5, low: true, min: 3, value: perGame(outOfBoundsMisses) },

  { kind: "apg", group: "Passing", name: "Assists a game", label: (t) => `${some("assist")(t)} a game`, step: 0.5, min: 3, value: perGame(line((l) => l.ast)) },
  { kind: "gameAst", group: "Passing", name: "Assists in one game", label: inOne("assist"), step: 1, best: true, min: 1, value: most(filmed, (l) => l.ast) },
  { kind: "tovpg", group: "Passing", name: "Turnovers a game, at most", label: (t) => `${t} or fewer turnovers a game`, step: 0.5, low: true, min: 3, value: perGame(line((l) => l.tov)) },
  { kind: "cleanGames", group: "Passing", name: "Games without a turnover", label: (t) => `${some("game")(t)} without a turnover`, step: 1, total: true, min: 0, value: total(filmed, line((l) => (l.tov === 0 ? 1 : 0))) },

  { kind: "rpg", group: "Rebounding", name: "Rebounds a game", label: (t) => `${some("rebound")(t)} a game`, step: 0.5, min: 3, value: perGame(line((l) => l.reb)) },
  { kind: "orpg", group: "Rebounding", name: "Offensive rebounds a game", label: (t) => `${some("offensive rebound")(t)} a game`, step: 0.5, min: 3, value: perGame((g, p) => getGameStats(g, p).oreb) },
  { kind: "gameReb", group: "Rebounding", name: "Rebounds in one game", label: inOne("rebound"), step: 1, best: true, min: 1, value: most(filmed, (l) => l.reb) },

  { kind: "stocks", group: "Defense", name: "Steals and blocks a game", label: (t) => `${t} steals and blocks a game`, step: 0.5, min: 3, value: perGame(line((l) => l.stl + l.blk)) },
  // Stops as Two-Way counts them: a miss after the shooter got past the defender is not one.
  { kind: "stopsPg", group: "Defense", name: "Stops a game (misses forced)", label: (t) => `${some("stop")(t)} a game`, step: 0.5, min: 3, value: perGame((g, p) => { const d = gameDefenseStats(g, p); return d.stops - d.beatMisses }) },

  { kind: "twoWay", group: "Winning", name: "Two-Way a game", label: (t) => `${t} Two-Way a game`, step: 0.5, min: 3, value: perGame(line((l) => l.twoWay ?? 0)) },
  {
    kind: "winPct", group: "Winning", name: "Win percent", label: (t) => `Win ${t}% of games`, step: 5, pct: true, min: 5,
    value: (games, p) => {
      const rs = played(games, p).map((g) => playerGameResult(g, p)).filter((r) => r === "W" || r === "L")
      return { value: rs.length ? (rs.filter((r) => r === "W").length / rs.length) * 100 : null, n: rs.length }
    },
    results: (rs) => (rs.length ? (wins(rs) / rs.length) * 100 : null),
  },
  { kind: "wins", group: "Winning", name: "Games won", label: (t) => `Win ${some("game")(t)}`, step: 1, total: true, min: 0, value: total(played, (g, p) => (playerGameResult(g, p) === "W" ? 1 : 0)), results: wins },
  {
    kind: "streak", group: "Winning", name: "Wins in a row", label: (t) => `Win ${t} in a row`, step: 1, best: true, min: 1,
    value: (games, p) => { const gs = played(games, p); return { value: gs.length ? longest(gs.map((g) => playerGameResult(g, p) === "W")) : null, n: gs.length } },
    results: (rs) => (rs.length ? longest(rs.map((r) => r.won)) : null),
  },

  { kind: "games", group: "Showing up", name: "Games played", label: (t) => `Play ${some("game")(t)}`, step: 1, total: true, min: 0, value: total(played, () => 1), results: (rs) => rs.length },
  { kind: "nights", group: "Showing up", name: "Nights played", label: (t) => `Play ${some("night")(t)}`, step: 1, total: true, min: 0, value: (games, p) => { const gs = played(games, p); return { value: new Set(gs.map((g) => g.date)).size, n: gs.length } }, results: (rs) => new Set(rs.map((r) => r.date)).size },
]
export const goalDef = (k: string) => GOALS.find((g) => g.kind === k) ?? null

export function goalSeason(state: PooleanState, now: Date = new Date()): string {
  return (state.openingNight?.date ?? "").slice(0, 4) || String(now.getFullYear())
}

// A season's finished games in the order they were played.
export const seasonGames = (state: PooleanState, season: string) =>
  [...new Set(state.games.map((g) => g.date || "").filter((d) => d.startsWith(season)))].sort().flatMap((d) => nightOrder(state, d))

// How many goals a player can set a season (Ben, 2026-12-15: "Allow more than two season goal"; two before). Each sits in its own
// numbered slot from 1, which supabase/goals.sql and Poolean's /poolean/goal check against the same number.
export const MAX_GOALS = 5

/** A saved row's slot as a number from 1 to MAX_GOALS, or null when it is not one. */
export function goalSlot(raw: unknown): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= MAX_GOALS && raw !== null && raw !== "" ? n : null
}

export interface Goal {
  season: string
  player: string
  slot: number
  goal: GoalKind
  target: number
  owner: string
}

export interface Progress {
  value: number | null
  n: number
  share: number // 0..1 of the way
  done: boolean
  text: string // "4.2 a game so far, 3 games" or "Not started"
}

export function progress(state: PooleanState, g: Pick<Goal, "goal" | "target" | "player" | "season">): Progress {
  const def = goalDef(g.goal)!
  const { value, n } = def.value(seasonGames(state, g.season), g.player)
  if (value === null || (n === 0 && !def.total)) return { value: null, n, share: 0, done: false, text: "Nothing yet this season" }
  const met = def.low ? value <= g.target : value >= g.target
  const share = met ? 1 : def.low ? g.target / value : g.target > 0 ? Math.max(0, value / g.target) : 1
  const done = met && n >= def.min
  const shown = def.pct ? `${Math.round(value)}%` : Number.isInteger(value) ? String(value) : value.toFixed(1)
  if (def.total) return { value, n, share, done, text: `${shown} so far` }
  const unit = some(def.of === "shots" ? "shot" : "game")(n)
  const thin = met && !done ? `, needs ${def.min} to count` : ""
  return { value, n, share, done, text: `${def.best ? `best so far ${shown}` : `${shown} so far`}, ${unit}${thin}` }
}

// Last season's number, as a starting point when picking a target. Wins, streaks and showing up count every result, the old site's too
// (only a few of last summer's games are on film, and "Last summer: 4" would be a poor guide for someone who won 33).
export function lastSeason(state: PooleanState, kind: GoalKind, pid: string, season: string): number | null {
  const prev = String(Number(season) - 1)
  const def = goalDef(kind)!
  if (def.results) {
    const rs = allResults(state, oldGames()).filter((r) => r.date.startsWith(prev) && (r.won.includes(pid) || r.lost.includes(pid))).map((r) => ({ date: r.date, won: r.won.includes(pid) }))
    return rs.length ? def.results(rs) : null
  }
  const { value, n } = def.value(seasonGames(state, prev), pid)
  return n ? value : null
}

/** The hint beside a goal being picked: "Last summer: 33", or for a total only film can give, "Last summer: 45 in 9 filmed games". */
export function lastSummerWords(state: PooleanState, kind: GoalKind, pid: string, season: string): string {
  const v = lastSeason(state, kind, pid, season)
  if (v === null) return ""
  const def = goalDef(kind)!
  const games = filmed(seasonGames(state, String(Number(season) - 1)), pid).length
  return `Last summer: ${def.pct ? `${Math.round(v)}%` : Number.isInteger(v) ? v : v.toFixed(1)}${def.total && !def.results ? ` in ${some("filmed game")(games)}` : ""}`
}
