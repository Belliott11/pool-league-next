import { blendPct, UNKNOWN_PLAYER_PCT } from "@/lib/matchup"
import { playerLine } from "@/lib/nightRecap"
import { isOffseason } from "@/lib/offseason"
import { realSeasonsInOrder } from "@/lib/real"
import { winnerOf } from "@/lib/scorecard"
import type { Game, PooleanState } from "@/lib/types"

// Weekly fantasy (asked 2026-12-17: "weekly with repeat players", "salary caps and different values"). Each week runs Monday to Sunday
// (the games' own dates). A phone picks ROSTER players under the CAP, never itself; picks are not exclusive (everyone can take the same
// player) and can repeat week after week. Picks close at the week's first basket. Each game a picked player plays scores SCORING: a win
// and a point a point in every game, and the box score's extras in filmed games. Salaries are set from games before the week, so they
// stay put all week: a player's recent games (RECENT) leaned on the league's per game by LEAN games, AVERAGE_SALARY at the league's
// average, between MIN_SALARY and MAX_SALARY, rounded to 100. A player is leaned on what the rest of the record says about them, not on
// the league's average (asked 2026-12-17: "players with any data should be priced according to that"): their rating before the week
// (last summer's power ranking blended with every result before it, `ratingsBefore`) turned into points a game by a line fitted over the
// players with games here. Only a player with no ranking and no result at all is priced at the average. Everything here is worked out from the league data, never from anything a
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
/** basis: "games" when they have games here, "record" when only last summer's ranking or results price them, "none" for nothing on record. */
export interface Salary { salary: number; perGame: number; games: number; basis: "games" | "record" | "none" }

const iso = (d: Date) => d.toISOString().slice(0, 10)
const at = (day: string) => new Date(`${day}T12:00:00Z`)
export const addDays = (day: string, n: number): string => iso(new Date(at(day).getTime() + n * 86400000))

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
  const rating = ratingsBefore(state, week)
  // Points a game against rating, weighted by games, over everyone with both; used only when it slopes up.
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, fitted = 0
  for (const [id, list] of recent) {
    const x = rating.get(id)
    if (x === undefined || !list.length) continue
    const w = list.length, y = list.reduce((s, v) => s + v, 0) / w
    sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y; fitted++
  }
  const varX = sw ? sxx / sw - (sx / sw) ** 2 : 0
  const slope = fitted >= 3 && varX > 0 ? (sxy / sw - (sx / sw) * (sy / sw)) / varX : 0
  const expect = (id: string) => {
    const x = rating.get(id)
    return x === undefined || slope <= 0 ? lg : Math.max(0, sy / sw + slope * (x - sx / sw))
  }
  const out = new Map<string, Salary>()
  for (const p of state.players) {
    const list = recent.get(p.id) ?? []
    const prior = expect(p.id)
    const perGame = (list.reduce((s, x) => s + x, 0) + LEAN * prior) / (list.length + LEAN)
    const raw = lg > 0 ? (AVERAGE_SALARY * perGame) / lg : AVERAGE_SALARY
    const basis = list.length ? "games" : rating.has(p.id) ? "record" : "none"
    out.set(p.id, { salary: Math.round(Math.min(MAX_SALARY, Math.max(MIN_SALARY, raw)) / 100) * 100, perGame, games: list.length, basis })
  }
  byWeek.set(week, out)
  return out
}

/** Each player's rating (0 to 100) from what was known before the week: the latest power ranking they had, blended with every result
 * before it (the old site's list, then this site's games after it), as the pre-game read does. Players with neither are left out. */
export function ratingsBefore(state: PooleanState, week: string): Map<string, number> {
  const pct = new Map<string, number>(), nights = new Map<string, number>()
  const rec = new Map<string, { w: number; gp: number }>()
  const bump = (id: string, won: boolean) => {
    const r = rec.get(id) ?? rec.set(id, { w: 0, gp: 0 }).get(id)!
    r.gp++
    if (won) r.w++
  }
  let last = ""
  for (const season of realSeasonsInOrder()) {
    for (const [id, c] of Object.entries(season.cards)) {
      if (season.rankings.some((r) => r.date < week)) pct.set(id, c.powerPct), nights.set(id, season.rankings.filter((r) => r.date < week && r.players.some((x) => x.slug === id)).length)
    }
    for (const g of season.games) {
      if (g.date > last) last = g.date
      if (g.date >= week) continue
      g.a.forEach((id) => bump(id, g.w === "A"))
      g.b.forEach((id) => bump(id, g.w === "B"))
    }
  }
  for (const g of state.games) {
    if (g.test || g.liveInProgress || !g.date || g.date <= last || g.date >= week) continue
    const w = winnerOf(g)
    if (!w) continue
    g.teamA.forEach((id) => bump(id, w === "A"))
    g.teamB.forEach((id) => bump(id, w === "B"))
  }
  const out = new Map<string, number>()
  for (const id of new Set([...pct.keys(), ...rec.keys()])) out.set(id, blendPct(pct.get(id) ?? UNKNOWN_PLAYER_PCT, nights.get(id) ?? 0, rec.get(id)))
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

/** Whether fantasy has anything to offer: in season, or from the week before opening night's week. */
export function fantasyOpen(state: PooleanState, now = new Date()): boolean {
  if (!isOffseason(state)) return true
  const o = state.openingNight?.date
  return !!o && weekOf(o) <= addDays(weekOf(today(now)), 7)
}

// Example rosters for previews: Intel's editor preview of hidden features (preview.ts) and Poolean's practice party, so the waiting card
// has a locked week and a season table to show. Never saved.
const EXAMPLE_VOTER = "example-"
export const isExampleVoter = (voter: string): boolean => voter.startsWith(EXAMPLE_VOTER)
export const exampleName = (voter: string): string => `Example ${voter.slice(EXAMPLE_VOTER.length)}`

/** Three example fantasy rosters, under the cap, for the latest week with games, so a locked week and the table have something in them. */
export function exampleFantasy(state: PooleanState): { week: string; picks: FantasyPick[] } | null {
  const games = state.games.filter((g) => !g.test && !g.liveInProgress)
  if (!games.length) return null
  const week = weekOf(games.map((g) => g.date).sort().at(-1)!)
  const prices = new Map([...salaries(state, week)].map(([id, v]) => [id, v.salary]))
  const ids = [...new Set(games.filter((g) => weekOf(g.date) === week).flatMap((g) => [...g.teamA, ...g.teamB]))].sort()
  const triples: string[][] = []
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) for (let c = b + 1; c < ids.length; c++) {
    const t = [ids[a], ids[b], ids[c]]
    if (rosterCost(t, prices) <= CAP) triples.push(t)
  }
  if (triples.length < 3 || ROSTER !== 3) return null
  triples.sort((x, y) => rosterCost(y, prices) - rosterCost(x, prices) || x.join().localeCompare(y.join()))
  const chosen = [triples[0], triples[Math.floor(triples.length / 2)], triples.at(-1)!]
  return { week, picks: chosen.map((players, i) => ({ week, voter: `${EXAMPLE_VOTER}${i + 1}`, players })) }
}
