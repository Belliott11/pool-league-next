import { describe, isCloseMiss } from "@/lib/filmRoom"
import { playValues, pointsAdded, type PlayValue } from "@/lib/epa"
import { currentForm } from "@/lib/form"
import { dramaRanking } from "@/lib/drama"
import type { Name } from "@/lib/playWords"
import { playerLine } from "@/lib/nightRecap"
import type { Game, PooleanState } from "@/lib/types"
import { filmedGames } from "@/lib/filmed"
import { normalGames } from "@/lib/stats"
import { KINDS } from "@/lib/turnoverKinds"

// A player's last filmed night, graded against their own usual level only, never against anyone else (asked 2026-11-27, so a newer or
// weaker player is not marked down for being newer or weaker): half their Points added per game that night (epa.ts) against their form
// rating going into it (form.ts), half their Two-Way against their own Two-Way going in, allowing for how much a night swings by chance. Also the play
// that helped their team most and the one to fix (both with video when they have it), their record and points, how their form rating
// (form.ts) moved, and whether they were in the game of the night (drama.ts). Shown on their page and in "Next up for you".

// The bar a night is graded against: their usual level, but a player below the league average (0) is asked for a small step toward it,
// STEP of the way, so playing exactly at a low usual earns a C+ rather than a B and a B means a little growth (asked 2026-11-27: grading
// only against their own level could reinforce staying the same). Above-average players keep their usual as the bar. Never anyone else's.
export const STEP = 0.25
export const barFor = (usual: number, league = 0) => (usual < league ? usual + STEP * (league - usual) : usual)

// The grade is half Points added and half Two-Way (asked 2026-11-28): each side is how far the night sat above or below its bar in that
// stat's own night-to-night swing, and the two are averaged and rescaled by how closely they move together (RHO), so an A is as rare as
// before. Two-Way's usual level is the player's own games before the night leaned on the league average by TWO_PRIOR games, like the form
// rating's start (form.ts PRIOR_GAMES).
export const TWO_PRIOR = 8

// Grades by how unusual the night was for them: the share of their own nights it would beat, from how far it sat from their usual level
// in the night-to-night spread. No F: it is a friends' league.
export const GRADES: [number, string][] = [
  [0.9, "A+"],
  [0.75, "A"],
  [0.6, "B+"],
  [0.45, "B"],
  [0.3, "C+"],
  [0.15, "C"],
  [0, "D"],
]
export const gradeFor = (beat: number) => GRADES.find(([at]) => beat >= at)![1]

export interface NightReport {
  pid: string
  date: string
  games: string[]
  wins: number
  losses: number
  points: number
  added: number // Points added per game that night
  twoWay: number | null // Two-Way per game that night
  twoUsual: number | null // their Two-Way a game going in
  twoBar: number | null
  usual: number | null // their form rating going into the night; null on their first filmed night (no grade then)
  bar: number | null // what a B asks of them: their usual, nudged toward the league average when they are below it
  beat: number // the share of their own nights this one would beat (0 to 1)
  grade: string | null
  nights: number // their filmed nights so far
  best: PlayValue | null
  fix: PlayValue | null
  closeMiss: PlayValue | null // their costliest missed close shot that night, when the play to fix is something else
  formBefore: number | null
  formAfter: number | null
  gameOfNight: string | null // the night's most dramatic game, when they played in it
  followUp: FollowUp | null // how the last filmed night's play to fix went this time
  watch: string | null // what the next filmed night's report will look at ("bad passes")
}

// "One to fix" gets an answer (asked 2026-12-26: the report picked a play and never mentioned it again): the kind of mistake it was, and
// how often it happened that night against this one. Turnovers are counted by their logged kind, a miss by how many of that kind of
// shot went in.
type FixKey = string // "tov:<kind>", "tov", "close", "2", "3"
export interface FollowUp {
  date: string // the earlier night
  what: string // "bad passes"
  shots: boolean // makes out of shots, else a count
  before: { n: number; of: number } // of: shots taken, or games played that night
  now: { n: number; of: number }
  trend: "better" | "same" | "worse" | null // null when there is too little to say
}
const ENOUGH_SHOTS = 5
const ENOUGH_TOV = 3
const MANY: Record<string, string> = { badPass: "bad passes", lostHandle: "lost handles", stripped: "times stripped", driveError: "balls lost on a drive", decisionError: "bad decisions" }
const fixWhat = (k: FixKey) => (k === "close" ? "close shots" : k === "3" ? "3s" : k === "2" ? "longer 2s" : MANY[k.slice(4)] ?? "turnovers")

const typeOf = (state: PooleanState, p: PlayValue) => state.games.find((g) => g.id === p.gameId)?.turnoverEvents.find((t) => t.id === p.id)?.turnoverType ?? null
const shotKey = (p: PlayValue): FixKey => (p.points === 3 ? "3" : p.made ? (isCloseMiss({ ...p, made: false }) ? "close" : "2") : isCloseMiss(p) ? "close" : "2")
function fixKey(state: PooleanState, p: PlayValue): FixKey {
  if (p.kind === "shot") return shotKey(p)
  const t = typeOf(state, p)
  return t && t in MANY && KINDS.some((k) => k.key === t) ? `tov:${t}` : "tov"
}

const fixOf = (plays: PlayValue[], pid: string) => plays.filter((p) => p.t !== null && p.player === pid && p.value < 0).sort((x, y) => x.value - y.value)[0] ?? null

function followUp(state: PooleanState, pid: string, mine: Game[], date: string): FollowUp | null {
  const last = mine.map((g) => g.date).filter((d) => d < date).sort().at(-1)
  if (!last) return null
  const on = (d: string) => mine.filter((g) => g.date === d)
  const plays = (d: string) => playValues(state, on(d).map((g) => g.id)).filter((p) => p.player === pid)
  const old = plays(last)
  const fix = fixOf(old, pid)
  if (!fix) return null
  const key = fixKey(state, fix)
  const shots = !key.startsWith("tov")
  const tally = (d: string, ps: PlayValue[]) => {
    if (!shots) return { n: ps.filter((p) => p.kind === "turnover" && (key === "tov" || fixKey(state, p) === key)).length, of: on(d).length }
    const taken = ps.filter((p) => p.kind === "shot" && shotKey(p) === key)
    return { n: taken.filter((p) => p.made).length, of: taken.length }
  }
  const before = tally(last, old)
  const now = tally(date, plays(date))
  // Turnovers a normal-length game (fewer is better), or the share made.
  const rate = (x: { n: number; of: number }, d: string) => (shots ? x.n / x.of : -x.n / normalGames(on(d)))
  // A verdict needs a little to go on: ENOUGH_SHOTS each night, or ENOUGH_TOV between the two. Under that, only the numbers.
  const thin = shots ? Math.min(before.of, now.of) < ENOUGH_SHOTS : before.n + now.n < ENOUGH_TOV
  const gain = thin ? null : rate(now, date) - rate(before, last)
  const same = shots ? 0.1 : 0.5
  return { date: last, what: fixWhat(key), shots, before, now, trend: gain === null ? null : Math.abs(gain) < same ? "same" : gain > 0 ? "better" : "worse" }
}

/** "Bad passes: 3 in 2 games on August 10, 1 in 4 games this time. Better." */
export function followWords(f: FollowUp, day: (date: string) => string): string {
  const what = f.what[0].toUpperCase() + f.what.slice(1)
  const g = (n: number) => `${n} ${n === 1 ? "game" : "games"}`
  const line = f.shots
    ? `${what}: ${f.before.n} of ${f.before.of} on ${day(f.date)}, ${f.now.of ? `${f.now.n} of ${f.now.of}` : "none taken"} this time.`
    : `${what}: ${f.before.n} in ${g(f.before.of)} on ${day(f.date)}, ${f.now.n} in ${g(f.now.of)} this time.`
  return line + (f.trend === "better" ? " Better." : f.trend === "same" ? " About the same." : f.trend === "worse" ? " Still one to work on." : "")
}

// Every player-night's Points added per game, for the grade's scale.
function nightValues(state: PooleanState): Map<string, number> {
  const per = new Map<string, { sum: number; n: number }>()
  for (const g of filmedGames(state))
    for (const r of pointsAdded(state, { only: g.id }).rows) {
      const k = `${r.id}|${g.date}`
      const v = per.get(k) ?? per.set(k, { sum: 0, n: 0 }).get(k)!
      v.sum += r.total
      v.n++
    }
  return new Map([...per].map(([k, v]) => [k, v.sum / v.n]))
}

// Every player's Two-Way in each filmed game, the league's average, how much a game swings around a player's own level (pooled), and how
// closely a game's Two-Way and Points added move together. Kept per copy of the league data.
type TwoWayModel = { lines: Map<string, { date: string; v: number }[]>; league: number; noise: number; rho: number }
const twoCache = new WeakMap<PooleanState, TwoWayModel>()
function twoWayModel(state: PooleanState): TwoWayModel {
  const kept = twoCache.get(state)
  if (kept) return kept
  const lines = new Map<string, { date: string; v: number }[]>()
  const pairs: [number, number][] = []
  for (const g of filmedGames(state)) {
    const pa = new Map(pointsAdded(state, { only: g.id }).rows.map((r) => [r.id, r.total]))
    for (const id of [...g.teamA, ...g.teamB]) {
      const v = playerLine(g, id).twoWay
      if (v === null) continue
      ;(lines.get(id) ?? lines.set(id, []).get(id)!).push({ date: g.date, v })
      pairs.push([v, pa.get(id) ?? 0])
    }
  }
  const all = [...lines.values()].flat().map((x) => x.v)
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0)
  const league = mean(all)
  let ss = 0, n = 0
  for (const v of lines.values()) {
    const m = mean(v.map((x) => x.v))
    for (const x of v) (ss += (x.v - m) ** 2), n++
  }
  const noise = n > lines.size ? Math.sqrt(ss / (n - lines.size)) : 5
  const mx = mean(pairs.map((p) => p[0])), my = mean(pairs.map((p) => p[1]))
  const cov = mean(pairs.map((p) => (p[0] - mx) * (p[1] - my)))
  const sx = Math.sqrt(mean(pairs.map((p) => (p[0] - mx) ** 2))), sy = Math.sqrt(mean(pairs.map((p) => (p[1] - my) ** 2)))
  const rho = sx > 0 && sy > 0 ? Math.max(0, Math.min(0.95, cov / (sx * sy))) : 0
  const model = { lines, league, noise, rho }
  twoCache.set(state, model)
  return model
}

// The filmed nights a player played, newest first.
export function nightsOf(state: PooleanState, pid: string): string[] {
  return [...new Set(filmedGames(state).filter((g) => g.teamA.includes(pid) || g.teamB.includes(pid)).map((g) => g.date))].sort().reverse()
}

// Every player's report for one filmed night (the night recap's "Night grades"), best grade first, first nights (no grade) last.
export function nightGrades(state: PooleanState, date: string): NightReport[] {
  const ids = [...new Set(filmedGames(state).filter((g) => g.date === date).flatMap((g) => [...g.teamA, ...g.teamB]))]
  return ids
    .map((id) => ({ id, r: nightReport(state, id, date) }))
    .filter((x): x is { id: string; r: NightReport } => !!x.r)
    .sort((a, b) => (b.r.grade ? b.r.beat : -1) - (a.r.grade ? a.r.beat : -1))
    .map((x) => x.r)
}

// The grading half of a night report: the night, the grade's inputs and the grade, without the plays or the night's drama (the Games home
// only needs the grade, and the drama ranking is most of a report's cost on a phone; 2026-12-13).
function graded(state: PooleanState, pid: string, on?: string) {
  const mine = filmedGames(state).filter((g) => g.teamA.includes(pid) || g.teamB.includes(pid))
  const date = on ?? mine.map((g) => g.date).sort().at(-1)
  if (!date || !mine.some((g) => g.date === date)) return null
  const tonight = mine.filter((g) => g.date === date)
  const values = nightValues(state)
  const added = values.get(`${pid}|${date}`) ?? 0
  const form = currentForm(state, undefined, true) // every game: a night is graded on its own line, whatever the filters
  const row = form.rows.find((r) => r.id === pid)
  const prior = row?.history.filter((h) => h.date < date).at(-1) ?? null
  // How much one game's Points added swings by chance (the parts' noise together), shrunk for a night of several games, plus how unsure
  // their usual level still is.
  const gameNoise = Math.sqrt(Object.values(form.noise).reduce((a, n) => a + n * n, 0))
  const spread = prior ? Math.sqrt((gameNoise * gameNoise) / tonight.length + prior.sd * prior.sd) : 1
  const bar = prior ? barFor(prior.mean) : 0
  // The Two-Way side: tonight's Two-Way a game against their own level going in, in the same way.
  const tw = twoWayModel(state)
  const mineTw = tw.lines.get(pid) ?? []
  const tonightTw = mineTw.filter((x) => x.date === date).map((x) => x.v)
  const beforeTw = mineTw.filter((x) => x.date < date).map((x) => x.v)
  const twoWay = tonightTw.length ? tonightTw.reduce((a, x) => a + x, 0) / tonightTw.length : null
  const twoUsual = beforeTw.length ? (beforeTw.reduce((a, x) => a + x, 0) + TWO_PRIOR * tw.league) / (beforeTw.length + TWO_PRIOR) : null
  const twoBar = twoUsual === null ? null : barFor(twoUsual, tw.league)
  const zPa = prior ? (added - bar) / spread : 0
  const zTw = twoWay !== null && twoBar !== null ? (twoWay - twoBar) / Math.sqrt((tw.noise * tw.noise) / tonightTw.length + (tw.noise * tw.noise) / (beforeTw.length + TWO_PRIOR)) : null
  // Two scores that move together are averaged and rescaled so the blend swings as much as one score does.
  const z = zTw === null ? zPa : (zPa + zTw) / Math.sqrt(2 + 2 * tw.rho)
  const beat = prior ? normalCdf(z) : 0.5
  return { mine, date, tonight, added, row, prior, bar, twoWay, twoUsual, twoBar, beat }
}

// A player's last filmed night's grade and date (or the night named), for the Games home's "Next up for you" and a folded night report.
export function nightGrade(state: PooleanState, pid: string, on?: string): { grade: string | null; date: string } | null {
  const g = graded(state, pid, on)
  return g ? { grade: g.prior ? gradeFor(g.beat) : null, date: g.date } : null
}

// A player's night, graded: their last filmed night, or the one named.
export function nightReport(state: PooleanState, pid: string, on?: string): NightReport | null {
  const g = graded(state, pid, on)
  if (!g) return null
  const { mine, date, tonight, added, row, prior, bar, twoWay, twoUsual, twoBar, beat } = g
  const nights = new Set(mine.filter((g) => g.date <= date).map((g) => g.date)).size
  let wins = 0
  let losses = 0
  let points = 0
  for (const g of tonight) {
    const side = g.teamA.includes(pid) ? "A" : "B"
    const pts = (team: string[]) => g.scoringEvents.filter((e) => e.made !== false && team.includes(e.scorerId)).reduce((a, e) => a + e.points, 0)
    const a = pts(g.teamA)
    const b = pts(g.teamB)
    if ((side === "A" && a > b) || (side === "B" && b > a)) wins++
    else if (a !== b) losses++
    points += g.scoringEvents.filter((e) => e.made !== false && e.scorerId === pid).reduce((s, e) => s + e.points, 0)
  }
  // Their plays that night with video: the best as shooter or passer, the one to fix as shooter or who lost the ball.
  const plays = playValues(state, tonight.map((g) => g.id)).filter((p) => p.t !== null)
  const best = plays.filter((p) => (p.player === pid || p.passer === pid) && p.value > 0).sort((x, y) => y.value - x.value)[0] ?? null
  const fix = fixOf(plays, pid)
  const miss = plays.filter((p) => p.player === pid && isCloseMiss(p)).sort((x, y) => x.value - y.value)[0] ?? null
  const closeMiss = miss && miss !== fix ? miss : null
  // The form rating just before this night and after it.
  const before = prior?.mean ?? (row ? 0 : null)
  const after = row?.history.filter((h) => h.date <= date).at(-1)?.mean ?? null
  const ofNight = dramaRanking(state, date)
  const gameOfNight = ofNight.length > 1 && tonight.some((g) => g.id === ofNight[0].gameId) ? ofNight[0].gameId : null
  return { pid, date, games: tonight.map((g) => g.id), wins, losses, points, added, twoWay, twoUsual, twoBar, usual: prior?.mean ?? null, bar: prior ? bar : null, beat, grade: prior ? gradeFor(beat) : null, nights, best, fix, closeMiss, formBefore: before, formAfter: after, gameOfNight, followUp: followUp(state, pid, mine, date), watch: fix ? fixWhat(fixKey(state, fix)) : null }
}

export const playLine = (p: PlayValue, name: Name) => describe(p, name)

// The standard normal's cumulative chance (Abramowitz and Stegun 26.2.17, accurate to about 1e-7).
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2)
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z > 0 ? 1 - p : p
}
