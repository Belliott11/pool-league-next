// Compute layer, ported verbatim from dashboard/app.js per the migration plan: logic unchanged,
// just typed. Deliberately trimmed to what this app's first slice (Games list, Season Rates,
// Player Detail header) actually renders — not a toggle-complete port yet:
//   - qualifyingGamesForPlayer() omits the Include Outlier Games exclusion (IQR-based, see
//     app.js's own qualifyingGamesForPlayer) -- a per-player toggle, defaulted ON in the old app,
//     so leaving it out here matches that default exactly rather than silently diverging.
//   - Include Imbalanced Games / Include Past Seasons both default OFF in the old app too, so
//     hardcoding that default here (rather than porting the toggles themselves) matches it.
//   - shootingStats() omits the close/mid/arc/deep distance-banded splits (needs shot-location
//     calibration state this slice doesn't load) -- fgm/fga/tpm/tpa/ftm/fta are unaffected.
// Every formula that IS included is unchanged from app.js, not reimplemented from memory.

import { defenderShare } from "@/lib/beatRate"
import { OUTLIER_MIN_GAMES, filters, insideFences, sizeAllowed } from "@/lib/filters"
import { PER, gamePace } from "@/lib/per"
import type { Game, Player, PlayerGameStats, PooleanState } from "./types"

export function isBalancedGame(game: Game): boolean {
  return game.teamA.length === game.teamB.length
}

// A game with a box score whose team sizes the Include imbalanced games filter allows (see filters.ts).
export function isQualifyingGame(game: Game): boolean {
  return game.scoringEvents.length > 0 && sizeAllowed(game)
}

// A player's games for their rates. When Include outlier games is off and they have enough games, the ones whose two-way score sits
// outside the usual range for that player are left out. Same rule as the classic layer (legacy-core.ts).
export function qualifyingGamesForPlayer(state: PooleanState, playerId: string): Game[] {
  const base = state.games.filter((g) => isQualifyingGame(g) && (g.teamA.includes(playerId) || g.teamB.includes(playerId)))
  if (filters().outliers || base.length < OUTLIER_MIN_GAMES) return base
  const per = base.map((g) => {
    const s = getGameStats(g, playerId)
    return (twoWayScore(s, shootingStats(g, playerId), gameDefenseStats(g, playerId)) / paceOf(g)) * PER
  })
  const inside = insideFences(per)
  return base.filter((_, i) => inside[i])
}

// The games left out of one player's averages as outliers (Include outlier games off, enough games), or null when none are. The newer
// models (Points added, win chance added, form rating, teammates, fatigue) skip these for that player's own numbers, as the classic stats
// do; league rates and each game's own line still use every game.
export function outlierGames(state: PooleanState, playerId: string): Set<string> | null {
  if (filters().outliers) return null
  const base = state.games.filter((g) => isQualifyingGame(g) && (g.teamA.includes(playerId) || g.teamB.includes(playerId)))
  if (base.length < OUTLIER_MIN_GAMES) return null
  const kept = new Set(qualifyingGamesForPlayer(state, playerId).map((g) => g.id))
  const out = new Set(base.filter((g) => !kept.has(g.id)).map((g) => g.id))
  return out.size ? out : null
}

// One player's game counts for that player's averages and models under the current filters: even teams unless imbalanced games are
// included, and not one of their outliers. `skips` is outlierGames' answer, worked out once per player.
export const countsForPlayer = (g: Game, skips: Set<string> | null) => sizeAllowed(g) && !(skips && skips.has(g.id))

export function teamScore(game: Game, playerIds: string[]): number {
  return playerIds.reduce((sum, pid) => {
    const s = game.stats.find((st) => st.playerId === pid)
    return sum + (s ? s.pts : 0)
  }, 0)
}

export function gameTotalPoints(game: Game): number {
  return teamScore(game, game.teamA) + teamScore(game, game.teamB)
}

// The denominator of every per-game rate: how much game this was (see per.ts).
export const paceOf = (game: Game) => gamePace(game, gameTotalPoints(game))

// Every "a game" number is per normal-length game (Ben, 2026-12-18: "Normal length for all per game stat"): a total over some games
// divided by how many average games they add up to, so a player whose games ran short is not marked down for it. `normalGames` is that
// count; `perNormalGame(total, games)` the rate (NaN with no games).
export const normalGames = (games: Game[]) => games.reduce((s, g) => s + paceOf(g), 0) / PER
export const perNormalGame = (total: number, games: Game[]) => {
  const n = normalGames(games)
  return n > 0 ? total / n : NaN
}

export function playerGameResult(game: Game, playerId: string): "W" | "L" | "T" | null {
  const onA = game.teamA.includes(playerId)
  const onB = game.teamB.includes(playerId)
  if (!onA && !onB) return null

  let outcome: "A" | "B" | "T"
  if (game.scoringEvents.length > 0) {
    const scoreA = teamScore(game, game.teamA)
    const scoreB = teamScore(game, game.teamB)
    outcome = scoreA === scoreB ? "T" : scoreA > scoreB ? "A" : "B"
  } else if (game.winner === "A" || game.winner === "B") {
    outcome = game.winner
  } else {
    return null
  }

  if (outcome === "T") return "T"
  const wonIt = (onA && outcome === "A") || (onB && outcome === "B")
  return wonIt ? "W" : "L"
}

export interface ShootingStats {
  fgm: number
  fga: number
  tpm: number
  tpa: number
  ftm: number
  fta: number
}

export function shootingStats(game: Game, playerId: string): ShootingStats {
  const shots = game.scoringEvents.filter((ev) => ev.scorerId === playerId)
  const made = (ev: Game["scoringEvents"][number]) => ev.made !== false
  const fg = shots.filter((ev) => ev.points === 2 || ev.points === 3)
  const three = shots.filter((ev) => ev.points === 3)
  const ft = shots.filter((ev) => ev.points === 1)
  return {
    fgm: fg.filter(made).length,
    fga: fg.length,
    tpm: three.filter(made).length,
    tpa: three.length,
    ftm: ft.filter(made).length,
    fta: ft.length,
  }
}

export interface DefenseStats {
  ptsAllowed: number
  timesBeaten: number
  stops: number // every miss against this defender, which Opp FG% needs
  beatMisses: number // of those, misses off a shot where the defender got beat: no stop credit
  blocksNotAlreadyStopped: number
}

export function gameDefenseStats(game: Game, playerId: string): DefenseStats {
  const against = game.scoringEvents.filter((ev) => (ev.defenderIds || []).includes(playerId))
  const madeAgainst = against.filter((ev) => ev.made !== false)
  // A double team splits each shot between its defenders (half each for two), so nobody carries a teammate's share. The classic
  // layer does the same (see legacy-core.ts), and the two must agree or the same player gets two different scores.
  const share = (list: typeof against) => list.reduce((n, ev) => n + defenderShare(ev), 0)
  const timesBeaten = share(madeAgainst)
  const stops = share(against.filter((ev) => ev.made === false))
  const beatMisses = share(against.filter((ev) => ev.made === false && ev.contestLevel === "beat"))
  const blocksNotAlreadyStopped = game.scoringEvents.filter(
    (ev) => ev.blockerId === playerId && ev.made === false && !(ev.defenderIds || []).includes(playerId),
  ).length
  return {
    ptsAllowed: madeAgainst.reduce((sum, ev) => sum + ev.points * defenderShare(ev), 0),
    timesBeaten,
    stops,
    beatMisses,
    blocksNotAlreadyStopped,
  }
}

export function pct(made: number, attempted: number): number | null {
  return attempted > 0 ? Math.round((made / attempted) * 100) : null
}

export function trueShootingPct(pts: number, fga: number, fta: number): number | null {
  const denom = 2 * (fga + 0.44 * fta)
  return denom > 0 ? Math.round((pts / denom) * 100) : null
}

export function turnoverPct(tov: number, fga: number, fta: number): number | null {
  const denom = fga + 0.44 * fta + tov
  return denom > 0 ? Math.round((tov / denom) * 100) : null
}

export function formatAstTov(ast: number, tov: number): string {
  if (tov === 0) return ast === 0 ? "0.0" : "∞"
  return (ast / tov).toFixed(1)
}

export function offensiveRating(s: PlayerGameStats, sh: ShootingStats): number {
  return (
    s.pts +
    0.4 * sh.fgm -
    0.7 * sh.fga -
    0.4 * (sh.fta - sh.ftm) +
    0.7 * s.oreb +
    0.3 * s.dreb +
    0.7 * s.ast -
    0.4 * s.pf -
    s.tov
  )
}

export function defensiveRating(s: PlayerGameStats, def: DefenseStats): number {
  return s.stl + 0.7 * def.blocksNotAlreadyStopped + (def.stops - def.beatMisses) - def.timesBeaten - 0.4 * def.ptsAllowed
}

export interface TovSplit {
  liveBall: number
  shotBased: number
  total: number
}

export function computeTovSplit(state: PooleanState, playerId: string): TovSplit {
  let liveBall = 0
  let shotBased = 0
  qualifyingGamesForPlayer(state, playerId).forEach((game) => {
    game.turnoverEvents
      .filter((ev) => ev.playerId === playerId)
      .forEach((ev) => {
        if (ev.missEventId) shotBased++
        else liveBall++
      })
  })
  return { liveBall, shotBased, total: liveBall + shotBased }
}

const STAT_FIELDS = ["pts", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf"] as const

export interface LeaderboardRow {
  player: Player
  gp: number
  wins: number
  losses: number
  ties: number
  winPct: number | null
  totals: PlayerGameStats
  shooting: ShootingStats
  ptsPer25: number
  astPer25: number
  tovSplit: TovSplit
  tovPct: number | null
  liveTovPer25: number // live-ball turnovers per game
  liveTovShare: number | null // percent of this player's turnovers that were live-ball
  astTov: string
  tsPct: number | null
  offRatingPer25: number
  twoWayPer25: number
}

// Mirrors computeLeaderboardUncached() in app.js, trimmed to the columns this slice's Season
// Rates table shows (see the file header comment for exactly what's deferred).
// A player's turnovers in one game: only giving the ball away without a shot (Ben, 2026-12-18). A missed shot ruled out of bounds is
// logged as a turnover tied to the miss (`missEventId`), but the shot already counts as a miss, so it is not a turnover here; it shows
// as "Misses out of bounds" instead. Worked out from the events, so stored box scores saved under the old count read the same.
const tovKept = new WeakMap<Game, Map<string, number>>()
export function turnoversOf(game: Game, playerId: string): number {
  let m = tovKept.get(game)
  if (!m) {
    m = new Map()
    for (const t of game.turnoverEvents ?? []) if (!t.missEventId) m.set(t.playerId, (m.get(t.playerId) ?? 0) + 1)
    tovKept.set(game, m)
  }
  return m.get(playerId) ?? 0
}
// A stored box score with turnovers counted as above.
const withTov = (game: Game, s: PlayerGameStats): PlayerGameStats => (game.turnoverEvents ? { ...s, tov: turnoversOf(game, s.playerId) } : s)

// Missed shots ruled out of bounds in one game.
export function outOfBoundsMisses(game: Game, playerId: string): number {
  return (game.turnoverEvents ?? []).filter((t) => t.missEventId && t.playerId === playerId).length
}

export function computeLeaderboard(state: PooleanState): LeaderboardRow[] {
  return state.players.map((p) => {
    const gamesPlayed = qualifyingGamesForPlayer(state, p.id)
    const totals: PlayerGameStats = {
      playerId: p.id,
      pts: 0,
      oreb: 0,
      dreb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      pf: 0,
    }
    const shooting: ShootingStats = { fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 }
    const defense: DefenseStats = { ptsAllowed: 0, timesBeaten: 0, stops: 0, beatMisses: 0, blocksNotAlreadyStopped: 0 }
    let wins = 0
    let losses = 0
    let ties = 0
    let combinedPoints = 0

    gamesPlayed.forEach((g) => {
      const stored = g.stats.find((st) => st.playerId === p.id)
      const s = stored && withTov(g, stored)
      if (s) STAT_FIELDS.forEach((f) => (totals[f] += s[f]))
      const sh = shootingStats(g, p.id)
      ;(Object.keys(shooting) as (keyof ShootingStats)[]).forEach((k) => (shooting[k] += sh[k]))
      const def = gameDefenseStats(g, p.id)
      defense.ptsAllowed += def.ptsAllowed
      defense.timesBeaten += def.timesBeaten
      defense.stops += def.stops
      defense.beatMisses += def.beatMisses
      defense.blocksNotAlreadyStopped += def.blocksNotAlreadyStopped
      combinedPoints += paceOf(g)
      const result = playerGameResult(g, p.id)
      if (result === "W") wins++
      else if (result === "L") losses++
      else if (result === "T") ties++
    })

    const gp = gamesPlayed.length
    const totalOffRating = offensiveRating(totals, shooting)
    const totalTwoWay = totalOffRating + defensiveRating(totals, defense)
    const per25 = (value: number) => (combinedPoints > 0 ? (value / combinedPoints) * PER : 0)
    const tovSplit = computeTovSplit(state, p.id)

    return {
      player: p,
      gp,
      wins,
      losses,
      ties,
      winPct: wins + losses > 0 ? pct(wins, wins + losses) : null,
      totals,
      shooting,
      ptsPer25: per25(totals.pts),
      astPer25: per25(totals.ast),
      tovSplit,
      tovPct: turnoverPct(tovSplit.liveBall, shooting.fga, shooting.fta),
      liveTovPer25: per25(tovSplit.liveBall),
      liveTovShare: pct(tovSplit.liveBall, tovSplit.total),
      astTov: formatAstTov(totals.ast, tovSplit.liveBall),
      tsPct: trueShootingPct(totals.pts, shooting.fga, shooting.fta),
      offRatingPer25: per25(totalOffRating),
      twoWayPer25: per25(totalTwoWay),
    }
  })
}

// ---- Games tab helpers (ported from app.js) ----

export function twoWayScore(s: PlayerGameStats, sh: ShootingStats, def: DefenseStats): number {
  return offensiveRating(s, sh) + defensiveRating(s, def)
}

// app.js's getOrCreatePlayerStats(), minus the "create": a rostered player with no stats row yet
// just reads as all zeros, without mutating the game.
export function getGameStats(game: Game, playerId: string): PlayerGameStats {
  const stored = game.stats.find((st) => st.playerId === playerId)
  return (
    (stored && withTov(game, stored)) ?? {
      playerId,
      pts: 0,
      oreb: 0,
      dreb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      pf: 0,
    }
  )
}

export function liveScoreOf(game: Game, team: string[]): number {
  return [...(game.liveScores ?? []), ...(game.scorekeeperScores ?? [])].filter((s) => team.includes(s.pid)).reduce((sum, s) => sum + s.points, 0)
}

export function isLiveScoreOnly(game: Game): boolean {
  return game.scoringEvents.length === 0 && (game.liveScores ?? []).length + (game.scorekeeperScores ?? []).length > 0
}

export function isCurrentSeasonGame(state: PooleanState, game: Game): boolean {
  return !state.currentSeasonStartedAt || (game.date || "") >= state.currentSeasonStartedAt
}

export function effectiveFgPct(fgm: number, tpm: number, fga: number): number | null {
  return fga > 0 ? Math.round(((fgm + 0.5 * tpm) / fga) * 100) : null
}

export function formatVideoTime(t: number | null | undefined): string {
  if (t === null || t === undefined) return "—"
  const s = Math.max(0, Math.round(t))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

// ---- Planner helpers (ported from app.js) ----

// Same per-game math as computeLeaderboard(), scoped to a specific subset of one player's games.
export function computeRateSummaryForGames(playerId: string, games: Game[]) {
  const totals: PlayerGameStats = { playerId, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 }
  const shooting: ShootingStats = { fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 }
  const defense: DefenseStats = { ptsAllowed: 0, timesBeaten: 0, stops: 0, beatMisses: 0, blocksNotAlreadyStopped: 0 }
  let combinedPoints = 0
  games.forEach((g) => {
    const stored = g.stats.find((st) => st.playerId === playerId)
    const s = stored && withTov(g, stored)
    if (s) STAT_FIELDS.forEach((f) => (totals[f] += s[f]))
    const sh = shootingStats(g, playerId)
    ;(Object.keys(shooting) as (keyof ShootingStats)[]).forEach((k) => (shooting[k] += sh[k]))
    const def = gameDefenseStats(g, playerId)
    defense.ptsAllowed += def.ptsAllowed
    defense.timesBeaten += def.timesBeaten
    defense.stops += def.stops
    defense.beatMisses += def.beatMisses
    defense.blocksNotAlreadyStopped += def.blocksNotAlreadyStopped
    combinedPoints += paceOf(g)
  })
  const totalOffRating = offensiveRating(totals, shooting)
  const totalTwoWay = totalOffRating + defensiveRating(totals, defense)
  const per25 = (value: number) => (combinedPoints > 0 ? (value / combinedPoints) * PER : 0)
  return { gp: games.length, offRatingPer25: per25(totalOffRating), twoWayPer25: per25(totalTwoWay) }
}

// For each teammate this player has shared a team with, split their own games into "with" and
// "without" that teammate and compare per-game output across the split.
export function computeTeammateSynergy(state: PooleanState, playerId: string) {
  const qualifyingGames = qualifyingGamesForPlayer(state, playerId)
  const teammateIds = new Set<string>()
  qualifyingGames.forEach((g) => {
    const myTeam = g.teamA.includes(playerId) ? g.teamA : g.teamB
    myTeam.forEach((id) => {
      if (id !== playerId) teammateIds.add(id)
    })
  })
  return [...teammateIds]
    .map((teammateId) => {
      const withGames: Game[] = []
      const withoutGames: Game[] = []
      qualifyingGames.forEach((g) => {
        const myTeam = g.teamA.includes(playerId) ? g.teamA : g.teamB
        ;(myTeam.includes(teammateId) ? withGames : withoutGames).push(g)
      })
      return {
        teammate: state.players.find((p) => p.id === teammateId),
        with: computeRateSummaryForGames(playerId, withGames),
        without: computeRateSummaryForGames(playerId, withoutGames),
      }
    })
    .filter((r): r is typeof r & { teammate: Player } => !!r.teammate)
    .sort((a, b) => b.with.gp - a.with.gp)
}

// League-wide scorer-vs-defender FG pairs (an event with several tagged defenders counts once per
// defender), as app.js's computeMatchupGrid().
export function computeMatchupCells(state: PooleanState) {
  const cells: Record<string, { fgm: number; fga: number }> = {}
  state.games.filter(isQualifyingGame).forEach((g) => {
    g.scoringEvents.forEach((ev) => {
      ;(ev.defenderIds || []).forEach((defenderId) => {
        const cell = (cells[`${ev.scorerId}|${defenderId}`] ||= { fgm: 0, fga: 0 })
        cell.fga++
        if (ev.made !== false) cell.fgm++
      })
    })
  })
  return (scorerId: string, defenderId: string) => cells[`${scorerId}|${defenderId}`] ?? null
}
