import { sizeAllowed } from "@/lib/filters"
import { addGame, blank, boxValue, STATS, type Acc, type StatDef, type StatKey } from "@/lib/rankBoard"
import type { Game, PooleanState } from "@/lib/types"

// Which stats mean something (asked 2026-12-20, two ideas made one card so neither repeats the other): for each of the Leaderboard's
// box-score stats, (1) how many filmed games it takes before a player's number is more them than chance, and (2) whether it calls
// winners: the team whose players had more of it in their earlier games, did it win?
//
// (1) Split-half: each player's filmed games in order, alternate ones in each half, the stat worked out on each half the same way the
// Leaderboard does (rankBoard.ts addGame and boxValue), and the two halves correlated across players. A stat that is mostly skill
// agrees with itself; one that is mostly chance does not. Spearman-Brown turns that agreement over half a player's games into how much
// one game says, and so the games it takes for a player's number to be half skill (`settle`). Players need MIN_HALF games in each half.
// (2) Each finished filmed game the filters allow, every player's stat from their filmed games before that date (MIN_BEFORE or more),
// averaged over each team; the side with more of it (less for a "lower is better" stat) is the call. Games where either side has
// nobody measured, or the two are level, are not called.
//
// The results-only stats (wins, win rate, games) and the models (Points added, Win chance added, Clutch squared) are left out: the
// first are not box scores and the read already calls games from results (How good were the odds?), and the models are too slow to
// work out again for every split.

export const MIN_HALF = 2
export const MIN_PLAYERS = 4 // players with enough games in each half before a stat's agreement is worked out
export const MIN_BEFORE = 2
export const MIN_CALLS = 5

export interface Signal {
  key: StatKey
  label: string
  players: number // players in the split-half check
  r: number | null // agreement between the halves (correlation), null with too few players
  perGame: number | null // how much one game says (0 to 1)
  settle: number | null // filmed games until a player's number is half skill; null when the halves do not agree at all
  calls: number
  right: number
}

const counted = (g: Game) => g.scoringEvents.length > 0 && !g.liveInProgress && !g.stoppedEarly && !g.test && !!g.date && sizeAllowed(g)

function corr(xs: number[], ys: number[]): number | null {
  const n = xs.length
  if (n < 3) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) (sxy += (xs[i] - mx) * (ys[i] - my)), (sxx += (xs[i] - mx) ** 2), (syy += (ys[i] - my) ** 2)
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

export const signalStats = (): StatDef[] => STATS.filter((s) => s.group !== "Winning" && !s.filtered)

export function statSignal(state: PooleanState): Signal[] {
  const games = state.games.filter(counted).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const ids = new Set(state.players.map((p) => p.id))
  // Each player's filmed games in order, and the league's points a shot (Points over average), over the same games.
  const mine = new Map<string, Game[]>()
  const all = blank()
  for (const g of games)
    for (const id of new Set([...g.teamA, ...g.teamB])) {
      if (!ids.has(id) || !addGame(all, g, id)) continue
      ;(mine.get(id) ?? mine.set(id, []).get(id)!).push(g)
    }
  const rate = all.fga + 0.44 * all.fta ? all.pts / (all.fga + 0.44 * all.fta) : 0
  const totals = (id: string, gs: Game[]) => {
    const a = blank()
    for (const g of gs) addGame(a, g, id)
    return a
  }
  const halves = [...mine].filter(([, gs]) => gs.length >= 2 * MIN_HALF).map(([id, gs]) => ({
    a: totals(id, gs.filter((_, i) => i % 2 === 0)),
    b: totals(id, gs.filter((_, i) => i % 2 === 1)),
    half: gs.length / 2,
  }))
  // Before each game: every player's totals over their earlier filmed games (dates strictly before), built up night by night.
  const running = new Map<string, Acc>()
  const before: { g: Game; snap: Map<string, Acc> }[] = []
  let i = 0
  while (i < games.length) {
    const date = games[i].date
    const night: Game[] = []
    while (i < games.length && games[i].date === date) night.push(games[i++])
    const snap = new Map([...running].map(([id, a]) => [id, { ...a }]))
    for (const g of night) {
      if (g.winner === "A" || g.winner === "B") before.push({ g, snap })
      for (const id of new Set([...g.teamA, ...g.teamB])) if (ids.has(id)) addGame(running.get(id) ?? running.set(id, blank()).get(id)!, g, id)
    }
  }

  return signalStats().map((def) => {
    const pairs = halves.map((h) => [boxValue(def.key, h.a, rate), boxValue(def.key, h.b, rate), h.half] as const).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    const r = pairs.length >= MIN_PLAYERS ? corr(pairs.map((p) => p[0]), pairs.map((p) => p[1])) : null
    const h = pairs.length ? pairs.reduce((n, p) => n + p[2], 0) / pairs.length : 0
    // Spearman-Brown: agreement r over h games a half means one game is r / (h - (h - 1) r) skill.
    const perGame = r !== null && r > 0 ? r / (h - (h - 1) * r) : r === null ? null : 0
    const settle = perGame ? (1 - perGame) / perGame : null
    let calls = 0, right = 0
    for (const { g, snap } of before) {
      const side = (team: string[]) => {
        const vs = [...new Set(team)].map((id) => snap.get(id)).filter((a): a is Acc => !!a && a.filmed >= MIN_BEFORE).map((a) => boxValue(def.key, a, rate)).filter(Number.isFinite)
        return vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : null
      }
      const A = side(g.teamA), B = side(g.teamB)
      if (A === null || B === null || A === B) continue
      calls++
      if ((def.low ? A < B : A > B) === (g.winner === "A")) right++
    }
    return { key: def.key, label: def.label, players: pairs.length, r, perGame, settle, calls, right }
  })
}

export const NOTE_PLAYERS = 8 // players in the split-half check before the Leaderboard shows the settle line

/** The line under the Leaderboard for one stat, once enough players can be checked. */
export function settleLine(s: Signal | undefined): string | null {
  if (!s || s.players < NOTE_PLAYERS) return null
  if (s.settle === null) return "So far a player's two halves of games do not agree on this one, so it is mostly chance at these sample sizes."
  const n = Math.max(1, Math.round(s.settle))
  return `About ${n} filmed ${n === 1 ? "game" : "games"} before a player's number is more them than chance.`
}
