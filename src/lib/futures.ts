import { awardOdds, type OddsKey } from "@/lib/awardOdds"
import { LIVE_SCALE, type Bet, type Settled } from "@/lib/bets"
import { champions } from "@/lib/seasonTeams"
import { titleOdds } from "@/lib/titleOdds"
import type { PooleanState, SeasonTeamSet } from "@/lib/types"

// Season futures (asked 2026-12-17): season-long bets on who finishes first in the MVP race, the Best player race and the Defender race
// (the award race's own measures, awardOdds.ts), and which season team wins the title (titleOdds.ts). Phone-owned like every other bet
// (cast_bet, kind "future", supabase/bets.sql); the game id names the season ("season:<start>") or the set ("set:<id>"). A future is
// priced at the moment it was placed or last changed: the odds over the games finished before then. When the season closes (or the set,
// for the title) it pays LIVE_SCALE x (what happened less that chance): a pick that finishes first gains 100 x (1 - chance), a miss costs
// 100 x chance, a shared first place pays its share. So a fair bettor breaks even, and a long shot called early pays the most.

export const FUTURE_MARKETS = ["mvp", "best-player", "dpoy", "title"] as const
export type FutureMarket = (typeof FUTURE_MARKETS)[number]
export const MARKET_TEXT: Record<FutureMarket, string> = { mvp: "MVP race", "best-player": "Best player", dpoy: "Defender", title: "Season team title" }

const TZ = "America/New_York"
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ })

/** The open set a title future is placed on: the last season-team set without an end, once drafted. */
export const openSet = (state: PooleanState): SeasonTeamSet | null => (state.seasonTeamSets ?? []).filter((s) => !s.to).at(-1) ?? null

/** The game id a future is saved under now, or null when that market has nothing to bet on. */
export function futureKey(state: PooleanState, market: FutureMarket): string | null {
  if (market !== "title") return `season:${state.currentSeasonStartedAt ?? ""}`
  const set = openSet(state)
  return set ? `set:${set.id}` : null
}

/** The league as it stood at `at`: finished games dated before that day (New York), plus that day's games that ended before it. */
export function stateAt(state: PooleanState, at: string): PooleanState {
  const d = day(at)
  const t = Date.parse(at)
  const games = state.games.filter(
    (g) => !g.test && !g.liveInProgress && !!g.date && (g.date < d || (g.date === d && !!g.endedAt && Date.parse(g.endedAt) <= t)),
  )
  return { ...state, games }
}

export const futurePoints = (chance: number, outcome: number) => Math.round(LIVE_SCALE * (outcome - chance))

const awardCache = new WeakMap<PooleanState, Map<string, ReturnType<typeof awardOdds>>>()
const oddsCache = new WeakMap<PooleanState, Map<string, Map<string, number> | null>>()

/** Every pick's chance in one market at the moment `at` (keyed by player or team id), or null when there were no odds yet. */
export function futureOdds(state: PooleanState, gameId: string, market: string, at: string): Map<string, number> | null {
  if (!(FUTURE_MARKETS as readonly string[]).includes(market)) return null
  const cache = oddsCache.get(state) ?? oddsCache.set(state, new Map()).get(state)!
  const ck = `${gameId}|${market}|${at}`
  if (cache.has(ck)) return cache.get(ck)!
  const then = stateAt(state, at)
  let odds: Map<string, number> | null = null
  if (market === "title") {
    const set = (state.seasonTeamSets ?? []).find((s) => `set:${s.id}` === gameId)
    const t = set ? titleOdds(then, set) : null
    if (t && t.played > 0) odds = new Map(t.lines.map((l) => [l.team.id, l.odds]))
  } else {
    // One run of the award odds answers all three races, so it is kept per moment, not per market.
    const start = gameId.slice("season:".length)
    const ak = `${gameId}|awards|${at}`
    let a = awardCache.get(state)?.get(ak)
    if (a === undefined) {
      a = awardOdds({ ...then, currentSeasonStartedAt: start || null, games: then.games.filter((g) => g.date >= start) })
      ;(awardCache.get(state) ?? awardCache.set(state, new Map()).get(state)!).set(ak, a)
    }
    if (a) odds = new Map(a.odds[market as OddsKey].map((o) => [o.id, o.chance]))
  }
  if (odds && !odds.size) odds = null // nobody to bet on yet, such as a first night that is scored but not filmed
  cache.set(ck, odds)
  return odds
}

/** The chance the bet's pick had when it was placed, or null when there were no odds yet (no games in the season or set). */
export function futureChance(state: PooleanState, bet: Bet): number | null {
  if (bet.kind !== "future" || !bet.at) return null
  const odds = futureOdds(state, bet.gameId, bet.key, bet.at)
  return odds ? (odds.get(bet.pick) ?? 0) : null
}

/** What happened: the pick's share of first place once its season (or set) has closed, else null. */
export function futureOutcome(state: PooleanState, bet: Bet): number | null {
  if (bet.key === "title") {
    const won = champions(state).find((c) => `set:${c.set.id}` === bet.gameId)
    return won ? (won.line.team.id === bet.pick ? 1 : 0) : null
  }
  const start = bet.gameId.slice("season:".length)
  const closed = (state.seasonHistory ?? []).find((s) => (s.startedAt ?? "") === start)
  if (!closed) return null
  const games = state.games.filter((g) => g.date >= start && g.date < closed.endedAt)
  const end = awardOdds({ ...state, currentSeasonStartedAt: start || null, games }, { planned: 0 })
  if (!end) return null
  return end.odds[bet.key as OddsKey].find((o) => o.id === bet.pick)?.chance ?? 0
}

/** A future's result once its season or set has closed, or null. */
export function settleFuture(state: PooleanState, bet: Bet): (Settled & { closedOn: string }) | null {
  const chance = futureChance(state, bet)
  if (chance === null) return null
  const outcome = futureOutcome(state, bet)
  if (outcome === null) return null
  const closedOn =
    bet.key === "title"
      ? ((state.seasonTeamSets ?? []).find((s) => `set:${s.id}` === bet.gameId)?.to ?? "")
      : ((state.seasonHistory ?? []).find((s) => (s.startedAt ?? "") === bet.gameId.slice("season:".length))?.endedAt ?? "")
  return { bet, label: `${MARKET_TEXT[bet.key as FutureMarket]} future`, right: outcome > 0, points: futurePoints(chance, outcome), closedOn }
}
