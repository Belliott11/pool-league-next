import { liveTargetOf, winProbabilityFrom } from "@/lib/live"
import { backtestPick } from "@/lib/matchup"
import { linesFor, PRIOR_GAMES, type PropPick } from "@/lib/props"
import { playerLine } from "@/lib/nightRecap"
import { gameOver } from "@/lib/race"
import { winnerOf } from "@/lib/scorecard"
import type { Game, PooleanState } from "@/lib/types"

// Player props and live bets (asked 2026-11-30: "add player props and live bets with a leaderboard"). Bets are phone-owned like Pick'em
// and the points lines (supabase/bets.sql, cast_bet), never in the league data, and every one is scored here from the league data:
//   3s line: over or under a player's made 3s, picked before the first basket. The line is their 3s per point of target over earlier
//     games, leaned on the league's by PRIOR_GAMES games, times this game's target, rounded down to a half.
//   First basket: who scores it, picked before the first basket. Right pays STAKE times (players in the game less one): fair odds.
//   Live bets: after any basket of a live game, who wins from here, at that moment's live odds q for the side picked. Right pays
//     100 x (1 - q), wrong costs 100 x q, so a fair bettor breaks even and a good read gains: a long shot that comes in pays a lot.
//   Points and 3s lines (and the older points lines in prop_picks): right +STAKE, wrong -STAKE (lines sit near even).
// The betting board adds it all up per player. A bet on a game that has not finished counts nowhere yet.

export const STAKE = 50
export const LIVE_SCALE = 100

export type BetKind = "threes" | "first" | "live" | "future"

export interface Bet {
  gameId: string
  kind: BetKind
  key: string // threes: the player; first: "first"; live: the basket count when it was placed
  voter: string
  pick: string // threes: over/under; first: a player; live: A or B; future: a player or a season team
  at?: string // when it was placed or last changed (the database's updated_at); a future is priced at this moment
}

type Basket = { pid: string; points: number; side: "A" | "B" | null }

const done = (g: Game) => !g.test && !g.liveInProgress && !!winnerOf(g)

/** Every basket of a game in the order it was scored: the live baskets (by the time each was tapped), else the stat sheet's makes. */
export function basketsInOrder(game: Game): Basket[] {
  const side = (pid: string) => (game.teamA.includes(pid) ? "A" : game.teamB.includes(pid) ? "B" : null)
  const live = [...(game.liveScores ?? []), ...(game.scorekeeperScores ?? [])].map((s, i) => ({ ...s, i }))
  if (live.length) {
    const timed = live.every((s) => typeof s.at === "number")
    return [...live].sort((x, y) => (timed ? x.at! - y.at! : 0) || x.i - y.i).map((s) => ({ pid: s.pid, points: s.points, side: side(s.pid) }))
  }
  const evs = game.scoringEvents.filter((e) => e.made !== false)
  const timed = evs.length > 0 && evs.every((e) => typeof e.videoTime === "number")
  return (timed ? [...evs].sort((x, y) => x.videoTime! - y.videoTime!) : evs).map((e) => ({ pid: e.scorerId, points: e.points, side: side(e.scorerId) }))
}

const threesOf = (game: Game, pid: string) => basketsInOrder(game).filter((b) => b.pid === pid && b.points === 3).length

/** Every 3s line for one game, keyed by player, from the games finished before it. */
export function threeLines(state: PooleanState, game: Game): Map<string, number> {
  const at = state.games.findIndex((g) => g.id === game.id)
  const before = state.games.filter((g, i) => done(g) && (g.date < game.date || (g.date === game.date && i < at)))
  const rates = new Map<string, { n: number; per: number }>()
  let leagueN = 0
  let leaguePer = 0
  for (const g of before) {
    const per = liveTargetOf(g)
    for (const pid of [...g.teamA, ...g.teamB]) {
      const n = threesOf(g, pid)
      const r = rates.get(pid) ?? { n: 0, per: 0 }
      r.n += n
      r.per += per
      rates.set(pid, r)
      leagueN += n
      leaguePer += per
    }
  }
  const league = leaguePer ? leagueN / leaguePer : 0.03
  const target = liveTargetOf(game)
  const out = new Map<string, number>()
  for (const pid of [...game.teamA, ...game.teamB]) {
    const r = rates.get(pid) ?? { n: 0, per: 0 }
    const rate = (r.n + league * PRIOR_GAMES * target) / (r.per + PRIOR_GAMES * target)
    out.set(pid, Math.floor(rate * target) + 0.5)
  }
  return out
}

/** Team A's live chance after each basket (index 0 is the tip), from the score alone and the pre-game read, as on the live screens. */
export function liveChances(game: Game): number[] {
  const target = liveTargetOf(game)
  const pre = backtestPick(game) ?? game.prediction?.pA ?? null
  let a = 0
  let b = 0
  let nA = 0
  let nB = 0
  const out = [winProbabilityFrom(0, 0, target, pre)]
  for (const k of basketsInOrder(game)) {
    if (k.side === "A") (a += k.points), nA++
    else if (k.side === "B") (b += k.points), nB++
    else continue
    out.push(gameOver(a, b, target) ? (a > b ? 1 : 0) : winProbabilityFrom(a, b, target, pre, nA, nB))
  }
  return out
}

/** What a live bet on `side` at basket count `n` pays if right and costs if wrong. */
export function livePrice(game: Game, n: number, side: "A" | "B"): { q: number; win: number; lose: number } | null {
  const p = liveChances(game)[n]
  if (p === undefined) return null
  const q = side === "A" ? p : 1 - p
  return { q, win: Math.round(LIVE_SCALE * (1 - q)), lose: Math.round(LIVE_SCALE * q) }
}

export interface Settled {
  bet: Bet | PropPick
  label: string
  right: boolean
  points: number
}

/** One bet's result on a finished game, or null when the game has not finished or the bet cannot be scored. */
export function settle(state: PooleanState, bet: Bet): Settled | null {
  if (bet.kind === "future") return null // settled by futures.ts, once its season or set closes
  const g = state.games.find((x) => x.id === bet.gameId)
  if (!g || !done(g)) return null
  if (bet.kind === "threes") {
    const line = threeLines(state, g).get(bet.key)
    if (line === undefined || bet.voter === bet.key) return null
    const right = threesOf(g, bet.key) > line === (bet.pick === "over")
    return { bet, label: "3s line", right, points: right ? STAKE : -STAKE }
  }
  if (bet.kind === "first") {
    const first = basketsInOrder(g)[0]
    const players = g.teamA.length + g.teamB.length
    if (!first || players < 2) return null
    const right = first.pid === bet.pick
    return { bet, label: "First basket", right, points: right ? STAKE * (players - 1) : -STAKE }
  }
  const n = Number(bet.key)
  if (!Number.isInteger(n) || (bet.pick !== "A" && bet.pick !== "B")) return null
  const price = livePrice(g, n, bet.pick)
  if (!price || price.q <= 0 || price.q >= 1) return null
  const right = winnerOf(g) === bet.pick
  return { bet, label: "Live bet", right, points: right ? price.win : -price.lose }
}

/** An older points-line pick (prop_picks), scored against the line worked out from the league data. */
export function settlePointsLine(state: PooleanState, p: PropPick): Settled | null {
  const g = state.games.find((x) => x.id === p.gameId)
  if (!g || !done(g) || p.voter === p.pid) return null
  const line = linesFor(state, g).get(p.pid)
  if (line === undefined) return null
  const right = playerLine(g, p.pid).pts > line === (p.pick === "over")
  return { bet: p, label: "Points line", right, points: right ? STAKE : -STAKE }
}

export interface BoardRow {
  voter: string
  points: number
  right: number
  bets: number
  best: Settled | null // their biggest win
}

/** Which games a board counts: those dated after `after` and on or before `through` (YYYY-MM-DD), either end open. Poolean's Poker
 *  screen counts the bets between two poker nights this way (asked 2026-11-30: bragging only, nothing changes hands). */
export interface BoardWindow {
  after?: string
  through?: string
}

/** The betting board: every phone's points over every settled bet and points line, most points first. Settled season futures
 *  (futures.ts, settleFuture) come in already scored, each counted on the date its season or set closed. */
export function bettingBoard(state: PooleanState, props: PropPick[], bets: Bet[], window: BoardWindow = {}, futures: (Settled & { closedOn: string })[] = []): BoardRow[] {
  const rows = new Map<string, BoardRow>()
  const dates = new Map(state.games.map((g) => [g.id, g.date]))
  const inWindow = (gameId: string) => {
    const d = dates.get(gameId)
    return !!d && (!window.after || d > window.after) && (!window.through || d <= window.through)
  }
  const add = (voter: string, s: Settled | null, on?: string) => {
    if (!s) return
    if (on === undefined ? !inWindow(s.bet.gameId) : (window.after && on <= window.after) || (window.through && on > window.through)) return
    const r = rows.get(voter) ?? { voter, points: 0, right: 0, bets: 0, best: null }
    r.points += s.points
    r.bets++
    if (s.right) r.right++
    if (s.right && (!r.best || s.points > r.best.points)) r.best = s
    rows.set(voter, r)
  }
  for (const p of props) add(p.voter, settlePointsLine(state, p))
  for (const b of bets) add(b.voter, settle(state, b))
  for (const f of futures) add(f.bet.voter, f, f.closedOn)
  return [...rows.values()].sort((a, b) => b.points - a.points || b.right - a.right || a.bets - b.bets)
}

/** How many baskets a live game has, the key a live bet is placed under. */
export const basketCount = (game: Game) => (game.liveScores?.length ?? 0) + (game.scorekeeperScores?.length ?? 0)
