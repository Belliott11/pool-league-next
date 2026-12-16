import { backtestPick, ratingsFromResults, seasonCalls, withPriorGames } from "@/lib/matchup"
import { timelineOf } from "@/lib/oddsTimeline"
import { realSeasonsInOrder } from "@/lib/real"
import type { Game, PooleanState } from "@/lib/types"

// How good were the odds, night by night? Every result on record gets the pre-game read as it would have been called from the nights
// before it only (backtestPick), and every filmed game gets the live odds at the tip and after every basket (the same line as its Odds
// tab, timelineOf), each game counting once. Scored by log loss (a coin flip scores 0.693; lower is better) and by how often the
// favourite won. The season so far is the running total, so a change to the models shows up as better or worse here on new nights.

export const COIN = Math.log(2)
const CLAMP = 0.01
export const logLoss = (p: number, y: number) => {
  const q = Math.min(1 - CLAMP, Math.max(CLAMP, p))
  return -(y * Math.log(q) + (1 - y) * Math.log(1 - q))
}

export interface Call {
  date: string
  p: number // Team A's chance before the tip, called from earlier nights only
  y: number // 1 when Team A won
  game?: Game // the game, when it is one of this site's finished games
}

const finished = (g: Game) => !g.liveInProgress && !g.test && !g.stoppedEarly && (g.winner === "A" || g.winner === "B")
const key = (date: string, a: string[], b: string[]) => `${date}|${[...a].sort()}|${[...b].sort()}`

/** Every result with a pre-game call: the old site's results that are not also this site's games, then this site's finished games. */
export function preGameCalls(state: PooleanState): Call[] {
  const own = state.games.filter(finished)
  const ownKeys = new Set(own.flatMap((g) => [key(g.date, g.teamA, g.teamB), key(g.date, g.teamB, g.teamA)]))
  const out: Call[] = []
  realSeasonsInOrder()
    .flatMap((s) => s.games)
    .filter((g) => !ownKeys.has(key(g.date, g.a, g.b)))
    .forEach((g, i) => {
      const p = backtestPick({ id: `old-${i}`, date: g.date, teamA: g.a, teamB: g.b } as unknown as Game)
      if (p !== undefined) out.push({ date: g.date, p, y: g.w === "A" ? 1 : 0 })
    })
  for (const g of own) {
    const p = backtestPick(g)
    if (p !== undefined) out.push({ date: g.date, p, y: g.winner === "A" ? 1 : 0, game: g })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** A filmed game's live odds, averaged over the tip and every basket before the last (the last one only states the result). */
export function liveLoss(state: PooleanState, game: Game): number | null {
  if (!game.scoringEvents.length || !finished(game)) return null
  const t = timelineOf(state, game)
  const y = game.winner === "A" ? 1 : 0
  const moments = [t.start, ...t.steps.filter((s) => !s.ends).map((s) => s.after)]
  return moments.reduce((sum, p) => sum + logLoss(p, y), 0) / moments.length
}

export interface Score {
  games: number
  right: number // favourite won (a 50/50 call counts as half)
  loss: number // average log loss of the pre-game read
  live: { games: number; loss: number } | null // filmed games: the live odds' average log loss
}
export interface NightScore extends Score {
  date: string
}

function score(calls: Call[], state: PooleanState): Score {
  let loss = 0, right = 0, liveSum = 0, liveGames = 0
  for (const c of calls) {
    loss += logLoss(c.p, c.y)
    right += c.p === 0.5 ? 0.5 : (c.p > 0.5) === (c.y === 1) ? 1 : 0
    const l = c.game ? liveLoss(state, c.game) : null
    if (l !== null) (liveSum += l), liveGames++
  }
  return { games: calls.length, right, loss: calls.length ? loss / calls.length : 0, live: liveGames ? { games: liveGames, loss: liveSum / liveGames } : null }
}

const cache = new WeakMap<PooleanState, { nights: NightScore[]; total: Score }>()
/** Each night's score and the running total over every night, newest night last. */
export function scorecard(state: PooleanState): { nights: NightScore[]; total: Score } {
  const kept = cache.get(state)
  if (kept) return kept
  const calls = preGameCalls(state)
  const dates = [...new Set(calls.map((c) => c.date))]
  const out = { nights: dates.map((date) => ({ date, ...score(calls.filter((c) => c.date === date), state) })), total: score(calls, state) }
  cache.set(state, out)
  return out
}

// ---------- Is the read too sure? ----------
// A temperature on the read's log-odds (above 1 sharper, below 1 toward 50/50), fitted for each night from the nights before it only, so
// the check is as honest as the read's own. The read changes only if the corrected calls score better over every night (see the test).
const logit = (p: number) => Math.log(p / (1 - p))
const sig = (z: number) => 1 / (1 + Math.exp(-z))
export const tempered = (p: number, t: number) => sig(t * logit(Math.min(1 - 1e-9, Math.max(1e-9, p))))
const TEMPS = Array.from({ length: 31 }, (_, i) => 0.5 + i * 0.05) // 0.5 to 2.0
export const MIN_FIT_CALLS = 10

export function bestTemperature(calls: Call[]): number {
  let best = 1, bestLoss = Infinity
  for (const t of TEMPS) {
    const l = calls.reduce((s, c) => s + logLoss(tempered(c.p, t), c.y), 0)
    if (l < bestLoss - 1e-12) (best = t), (bestLoss = l)
  }
  return best
}

export interface TemperatureCheck {
  games: number
  plain: number // average log loss of the read as it is
  corrected: number // with each night's temperature fitted on earlier nights
  last: number // the temperature the nights so far would give
}
export function temperatureCheck(calls: Call[]): TemperatureCheck {
  const dates = [...new Set(calls.map((c) => c.date))].sort()
  let plain = 0, corrected = 0, n = 0
  for (const date of dates) {
    const before = calls.filter((c) => c.date < date)
    const t = before.length >= MIN_FIT_CALLS ? bestTemperature(before) : 1
    for (const c of calls.filter((x) => x.date === date)) {
      plain += logLoss(c.p, c.y)
      corrected += logLoss(tempered(c.p, t), c.y)
      n++
    }
  }
  return { games: n, plain: n ? plain / n : 0, corrected: n ? corrected / n : 0, last: calls.length >= MIN_FIT_CALLS ? bestTemperature(calls) : 1 }
}

// Next season's ratings lean on last year's by PRIOR_GAMES games (matchup.ts), untested until next season has games. Once it has
// MIN_SEASON_CALLS called games, this scores each setting in PRIOR_SWEEP on them (each call from earlier games only).
export const PRIOR_SWEEP = [2, 4, 6, 8, 12]
export const MIN_SEASON_CALLS = 10
export interface PriorGamesCheck {
  best: number
  games: number
  rows: { n: number; loss: number }[]
}
export function priorGamesCheck(): PriorGamesCheck | null {
  if (!ratingsFromResults()) return null
  if (seasonCalls().length < MIN_SEASON_CALLS) return null
  let games = 0
  const rows = PRIOR_SWEEP.map((n) =>
    withPriorGames(n, () => {
      const calls = seasonCalls()
      games = calls.length
      return { n, loss: calls.reduce((s, c) => s + logLoss(c.p, c.y), 0) / calls.length }
    }),
  )
  const best = rows.reduce((a, b) => (b.loss < a.loss ? b : a)).n
  return { best, games, rows }
}
