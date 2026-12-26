import { playerLine } from "@/lib/nightRecap"
import { isCloseShot } from "@/lib/scouting"
import { playerGameResult, shootingStats } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// Summer goals (the part with no database, so Poolean's copy runs it too): each player picks up to two goals for a season on their own phone (supabase/goals.sql), and their Player page shows how
// close they are, worked out from that season's games. Averages and rates need a few games or shots first (MIN), so one night does not
// read as done. A season is its calendar year: the opening night's when one is set, else this year.
export type GoalKind = "ppg" | "apg" | "rpg" | "threePct" | "ts" | "winPct" | "gamePts" | "gameAst" | "games" | "closePct" | "tovpg"

export interface GoalDef {
  kind: GoalKind
  name: string // in the picker
  label: (t: number) => string
  step: number
  pct?: boolean // the target is a percentage
  low?: boolean // reached by staying at or under the target (turnovers)
  min: number // games (or shots, for percentages) before it can count as reached
  // The player's number so far, and how much of a sample it rests on.
  value: (games: Game[], pid: string) => { value: number | null; n: number }
}

const played = (games: Game[], pid: string) => games.filter((g) => g.teamA.includes(pid) || g.teamB.includes(pid))
const filmed = (games: Game[], pid: string) => played(games, pid).filter((g) => g.scoringEvents.length > 0)
const avg = (gs: Game[], pid: string, f: (l: ReturnType<typeof playerLine>) => number) => ({ value: gs.length ? gs.reduce((n, g) => n + f(playerLine(g, pid)), 0) / gs.length : null, n: gs.length })

export const GOALS: GoalDef[] = [
  { kind: "ppg", name: "Points a game", label: (t) => `${t} ${t === 1 ? "point" : "points"} a game`, step: 0.5, min: 3, value: (gs, p) => avg(played(gs, p), p, (l) => l.pts) },
  { kind: "apg", name: "Assists a game", label: (t) => `${t} ${t === 1 ? "assist" : "assists"} a game`, step: 0.5, min: 3, value: (gs, p) => avg(filmed(gs, p), p, (l) => l.ast) },
  { kind: "rpg", name: "Rebounds a game", label: (t) => `${t} ${t === 1 ? "rebound" : "rebounds"} a game`, step: 0.5, min: 3, value: (gs, p) => avg(filmed(gs, p), p, (l) => l.reb) },
  {
    kind: "threePct", name: "Percent from 3",
    label: (t) => `${t}% from 3`,
    step: 1,
    pct: true,
    min: 15,
    value: (gs, p) => {
      let m = 0
      let a = 0
      for (const g of filmed(gs, p)) {
        const s = shootingStats(g, p)
        m += s.tpm
        a += s.tpa
      }
      return { value: a ? (m / a) * 100 : null, n: a }
    },
  },
  {
    kind: "closePct", name: "Percent on close shots",
    label: (t) => `${t}% on close shots`,
    step: 1,
    pct: true,
    min: 10,
    value: (gs, p) => {
      const shots = filmed(gs, p).flatMap((g) => g.scoringEvents.filter((e) => e.scorerId === p && isCloseShot(e)))
      return { value: shots.length ? (shots.filter((e) => e.made !== false).length / shots.length) * 100 : null, n: shots.length }
    },
  },
  { kind: "tovpg", name: "Turnovers a game, at most", label: (t) => `${t} or fewer turnovers a game`, step: 0.5, low: true, min: 3, value: (gs, p) => avg(filmed(gs, p), p, (l) => l.tov) },
  {
    kind: "ts", name: "True shooting percent",
    label: (t) => `${t}% true shooting`,
    step: 1,
    pct: true,
    min: 20,
    value: (gs, p) => {
      let pts = 0
      let fga = 0
      let fta = 0
      for (const g of filmed(gs, p)) {
        const s = shootingStats(g, p)
        pts += playerLine(g, p).pts
        fga += s.fga
        fta += s.fta
      }
      const tsa = fga + 0.44 * fta
      return { value: tsa ? (pts / (2 * tsa)) * 100 : null, n: fga }
    },
  },
  {
    kind: "winPct", name: "Win percent",
    label: (t) => `Win ${t}% of games`,
    step: 5,
    pct: true,
    min: 5,
    value: (gs, p) => {
      const rs = played(gs, p).map((g) => playerGameResult(g, p)).filter((r) => r === "W" || r === "L")
      return { value: rs.length ? (rs.filter((r) => r === "W").length / rs.length) * 100 : null, n: rs.length }
    },
  },
  { kind: "gamePts", name: "Points in one game", label: (t) => `A ${t}-point game`, step: 1, min: 1, value: (gs, p) => ({ value: played(gs, p).reduce<number | null>((b, g) => Math.max(b ?? 0, playerLine(g, p).pts), null), n: played(gs, p).length }) },
  { kind: "gameAst", name: "Assists in one game", label: (t) => `A ${t}-assist game`, step: 1, min: 1, value: (gs, p) => ({ value: filmed(gs, p).reduce<number | null>((b, g) => Math.max(b ?? 0, playerLine(g, p).ast), null), n: filmed(gs, p).length }) },
  { kind: "games", name: "Games played", label: (t) => `Play ${t} games`, step: 1, min: 0, value: (gs, p) => ({ value: played(gs, p).length, n: played(gs, p).length }) },
]
export const goalDef = (k: string) => GOALS.find((g) => g.kind === k) ?? null

export function goalSeason(state: PooleanState, now: Date = new Date()): string {
  return (state.openingNight?.date ?? "").slice(0, 4) || String(now.getFullYear())
}

export const seasonGames = (state: PooleanState, season: string) => state.games.filter((g) => !g.liveInProgress && !g.test && (g.date || "").startsWith(season))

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
  if (value === null || (n === 0 && def.kind !== "games")) return { value: null, n, share: 0, done: false, text: "Nothing yet this season" }
  const met = def.low ? value <= g.target : value >= g.target
  const share = met ? 1 : def.low ? g.target / value : g.target > 0 ? Math.max(0, value / g.target) : 1
  const done = met && n >= def.min
  const shown = def.pct ? `${Math.round(value)}%` : Number.isInteger(value) ? String(value) : value.toFixed(1)
  const unit = def.kind === "threePct" || def.kind === "ts" || def.kind === "closePct" ? `${n} ${n === 1 ? "shot" : "shots"}` : `${n} ${n === 1 ? "game" : "games"}`
  const what = def.kind === "gamePts" || def.kind === "gameAst" ? `best so far ${shown}` : def.kind === "games" ? `${shown} so far` : `${shown} so far`
  const thin = met && !done ? `, needs ${def.min} to count` : ""
  return { value, n, share, done, text: def.kind === "games" ? what : `${what}, ${unit}${thin}` }
}

// Last season's number, as a starting point when picking a target.
export function lastSeason(state: PooleanState, kind: GoalKind, pid: string, season: string): number | null {
  const prev = String(Number(season) - 1)
  return goalDef(kind)!.value(seasonGames(state, prev), pid).value
}
