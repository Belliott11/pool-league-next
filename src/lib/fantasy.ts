import { playerLine } from "@/lib/nightRecap"
import { winnerOf } from "@/lib/scorecard"
import type { Game, PooleanState } from "@/lib/types"

// Weekly fantasy (asked 2026-12-17: "weekly with repeat players", "salary caps and different values"). Each week runs Monday to Sunday
// (the games' own dates). A phone picks ROSTER players under the CAP, never itself; picks are not exclusive (everyone can take the same
// player) and can repeat week after week. Picks close at the week's first basket. Each game a picked player plays scores SCORING: a win
// and a point a point in every game, and the box score's extras in filmed games. Salaries are set from games before the week, so they
// stay put all week: a player's recent games (RECENT) leaned on the league's per game by LEAN games, AVERAGE_SALARY at the league's
// average, between MIN_SALARY and MAX_SALARY, rounded to 100. Everything here is worked out from the league data, never from anything a
// phone sent: the database (supabase/fantasy.sql) keeps only who picked whom, and a roster over the cap scores nothing.

export const ROSTER = 3
export const CAP = 15000
export const AVERAGE_SALARY = 5000
export const MIN_SALARY = 3000
export const MAX_SALARY = 7500
export const RECENT = 10
export const LEAN = 3
export const SCORING = { win: 3, pt: 1, ast: 1.5, reb: 1, stl: 2, blk: 2, tov: -1 }

export interface FantasyPick { week: string; voter: string; players: string[] }
export interface Salary { salary: number; perGame: number; games: number }

const iso = (d: Date) => d.toISOString().slice(0, 10)
const at = (day: string) => new Date(`${day}T12:00:00Z`)
const addDays = (day: string, n: number) => iso(new Date(at(day).getTime() + n * 86400000))

/** The Monday of the week a date falls in. */
export const weekOf = (day: string): string => addDays(day, -((at(day).getUTCDay() + 6) % 7))
export const weekEnd = (week: string): string => addDays(week, 6)
/** Today in New York, where the games are played. */
export const today = (now = new Date()): string => now.toLocaleDateString("en-CA", { timeZone: "America/New_York" })

const baskets = (g: Game) => (g.liveScores?.length ?? 0) + (g.scorekeeperScores?.length ?? 0) + g.scoringEvents.length
const played = (g: Game, id: string) => g.teamA.includes(id) || g.teamB.includes(id)

export function gamePoints(g: Game, id: string): number {
  if (!played(g, id)) return 0
  const l = playerLine(g, id)
  const w = winnerOf(g)
  const won = w !== null && (w === "A" ? g.teamA : g.teamB).includes(id)
  return (won ? SCORING.win : 0) + l.pts * SCORING.pt + l.ast * SCORING.ast + l.reb * SCORING.reb + l.stl * SCORING.stl + l.blk * SCORING.blk + l.tov * SCORING.tov
}

export const weekGames = (state: PooleanState, week: string): Game[] =>
  state.games.filter((g) => !g.test && !!g.date && g.date >= week && g.date <= weekEnd(week))

/** Picks close at the week's first basket: a finished game that week, or a live one with a basket in. */
export const isLocked = (state: PooleanState, week: string): boolean =>
  weekGames(state, week).some((g) => !g.liveInProgress || baskets(g) > 0)

const salaryCache = new WeakMap<PooleanState, Map<string, Map<string, Salary>>>()

export function salaries(state: PooleanState, week: string): Map<string, Salary> {
  const byWeek = salaryCache.get(state) ?? salaryCache.set(state, new Map()).get(state)!
  const hit = byWeek.get(week)
  if (hit) return hit
  const before = state.games
    .filter((g) => !g.test && !g.liveInProgress && !!g.date && g.date < week)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)) // newest first
  const recent = new Map<string, number[]>()
  for (const g of before) for (const id of [...g.teamA, ...g.teamB]) {
    const list = recent.get(id) ?? recent.set(id, []).get(id)!
    if (list.length < RECENT) list.push(gamePoints(g, id))
  }
  const all = [...recent.values()].flat()
  const lg = all.length ? all.reduce((s, x) => s + x, 0) / all.length : 0
  const out = new Map<string, Salary>()
  for (const p of state.players) {
    const list = recent.get(p.id) ?? []
    const perGame = (list.reduce((s, x) => s + x, 0) + LEAN * lg) / (list.length + LEAN)
    const raw = lg > 0 ? (AVERAGE_SALARY * perGame) / lg : AVERAGE_SALARY
    out.set(p.id, { salary: Math.round(Math.min(MAX_SALARY, Math.max(MIN_SALARY, raw)) / 100) * 100, perGame, games: list.length })
  }
  byWeek.set(week, out)
  return out
}

export const rosterCost = (ids: string[], sal: Map<string, number>): number => ids.reduce((s, id) => s + (sal.get(id) ?? AVERAGE_SALARY), 0)
const salaryOf = (s: Map<string, Salary>) => new Map([...s].map(([id, v]) => [id, v.salary]))

/** Why a roster cannot be saved, or null when it can. */
export function rosterProblem(voter: string, ids: string[], sal: Map<string, number>): string | null {
  if (ids.length !== ROSTER) return `Pick ${ROSTER} players.`
  if (new Set(ids).size !== ids.length) return "Pick a player only once a week, not twice."
  if (ids.includes(voter)) return "You can't pick yourself."
  if (rosterCost(ids, sal) > CAP) return `That is over the $${CAP.toLocaleString("en-US")} cap.`
  return null
}

export interface WeekRow { voter: string; players: { id: string; pts: number; salary: number }[]; total: number; over: boolean }

export function weekScores(state: PooleanState, week: string, picks: FantasyPick[], sal?: Map<string, number>): WeekRow[] {
  const prices = sal ?? salaryOf(salaries(state, week))
  const games = weekGames(state, week)
  const ptsOf = new Map<string, number>()
  const pts = (id: string) => ptsOf.get(id) ?? ptsOf.set(id, games.reduce((s, g) => s + gamePoints(g, id), 0)).get(id)!
  const rows = picks
    .filter((p) => p.week === week)
    .map((p) => {
      const over = rosterProblem(p.voter, p.players, prices) !== null
      const players = p.players.map((id) => ({ id, pts: pts(id), salary: prices.get(id) ?? AVERAGE_SALARY }))
      return { voter: p.voter, players, over, total: over ? 0 : players.reduce((s, x) => s + x.pts, 0) }
    })
  return rows.sort((a, b) => b.total - a.total || a.voter.localeCompare(b.voter))
}

export interface StandingRow { voter: string; total: number; weeks: number; weeksWon: number }

/** Season standings over every week with picks on or after the season's start; a week is won only once it is over. */
export function standings(state: PooleanState, picks: FantasyPick[], now = new Date()): StandingRow[] {
  const from = state.currentSeasonStartedAt ? weekOf(state.currentSeasonStartedAt) : ""
  const t = today(now)
  const rows = new Map<string, StandingRow>()
  for (const week of [...new Set(picks.map((p) => p.week))].filter((w) => w >= from).sort()) {
    const scores = weekScores(state, week, picks)
    const best = Math.max(...scores.map((r) => r.total))
    const over = weekEnd(week) < t
    for (const r of scores) {
      const s = rows.get(r.voter) ?? rows.set(r.voter, { voter: r.voter, total: 0, weeks: 0, weeksWon: 0 }).get(r.voter)!
      s.total += r.total
      s.weeks++
      if (over && best > 0 && r.total === best) s.weeksWon++
    }
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || b.weeksWon - a.weeksWon || a.voter.localeCompare(b.voter))
}
