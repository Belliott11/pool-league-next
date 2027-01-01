import { awardRace } from "@/lib/awardRace"
import { oldRanksBetween } from "@/lib/oldSite"
import { computeLeaderboard } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Preseason predictions: before opening night, everyone calls the award winners and the top three. They live in their
// own table (supabase/predictions.sql, read and saved in predictionsCloud.ts), keyed by the opening night date they were made under, and
// belong to that summer: they are matched by year, so moving opening night keeps them. They are scored
// as the new season plays out. No database code here: Poolean's shared copy uses the same scoring.
export interface Picks {
  mvp?: string
  dpoy?: string
  mip?: string
  duo?: string // two player ids joined by "|", sorted
  top3?: string[]
  jumps?: string[] // players they think will make a jump
}
export interface Entry {
  voter: string
  picks: Picks
}

export const AWARD_PICKS = [
  { key: "mvp", label: "MVP" },
  { key: "dpoy", label: "Defender" },
  { key: "mip", label: "Most improved" },
] as const

export const AWARD_POINTS = 2
export const EXACT_POINTS = 3
export const TOP3_POINTS = 1
export const JUMP_POINTS = 2
export const MAX_JUMPS = 3
export const JUMP_SPOTS = 2 // spots up the standings that count as a jump

// Who the group expects to make a jump, most picked first. A repeat on one entry counts once.
export function jumpPicks(entries: Entry[]): { id: string; votes: number }[] {
  const votes = new Map<string, number>()
  for (const e of entries) for (const id of new Set(e.picks.jumps ?? [])) votes.set(id, (votes.get(id) ?? 0) + 1)
  return [...votes].map(([id, n]) => ({ id, votes: n })).sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id))
}

// Who finished at least JUMP_SPOTS higher than the season before, counting only players ranked in both.
export function jumpers(before: string[], after: string[]): string[] {
  const inBoth = (xs: string[], other: string[]) => xs.filter((id) => other.includes(id))
  const was = inBoth(before, after)
  const now = inBoth(after, before)
  return now.filter((id, i) => was.indexOf(id) - i >= JUMP_SPOTS)
}

const yearOf = (date: string) => date.slice(0, 4)
export const sameSeason = (a: string | undefined, b: string | undefined) => !!a && !!b && yearOf(a) === yearOf(b)

// Everyone's entries for the summer `season` (an opening night) is in.
export const entriesOf = <T extends { season: string }>(all: T[], season: string | undefined): T[] => all.filter((e) => sameSeason(e.season, season))

// The season before this one: the latest opening night of an earlier year, or everything before it when there is none.
export const priorSeason = (seasons: string[], season: string) => [...seasons].filter((s) => yearOf(s) < yearOf(season)).sort().at(-1) ?? ""

export const duoKey = (a: string, b: string) => [a, b].sort().join("|")

export interface Actual {
  mvp?: string
  dpoy?: string
  mip?: string
  duo?: string
  top3: string[]
  jumps: string[]
}

// The season that started on opening night, up to (not including) the next one's.
const seasonFrom = (state: PooleanState, from: string, to?: string): PooleanState => ({
  ...state,
  games: state.games.filter((g) => g.date >= from && (to === undefined || g.date < to)),
  currentSeasonStartedAt: from,
})

// The order for that season: two-way per game over at least 3 games. Where the old site has power rankings from nights inside
// the season, each player's two-way spot (0 to 100) is averaged with their old power percentile, so players whose games
// were never filmed are scored too. Seasons the old site did not cover are ordered by two-way alone.
export function actualOrder(state: PooleanState, from: string, to?: string): string[] {
  const rated = computeLeaderboard(seasonFrom(state, from, to))
    .filter((r) => r.gp >= 3)
    .sort((a, b) => b.twoWayPer25 - a.twoWayPer25)
    .map((r) => r.player.id)
  const old = oldRanksBetween(from, to)
  if (old.size === 0) return rated
  const own = new Map(rated.map((id, i) => [id, rated.length > 1 ? (1 - i / (rated.length - 1)) * 100 : 50]))
  const known = new Set(state.players.map((p) => p.id))
  return [...new Set([...own.keys(), ...old.keys()])]
    .filter((id) => known.has(id))
    .map((id) => {
      const parts = [own.get(id), old.get(id)].filter((x): x is number => x !== undefined)
      return { id, score: parts.reduce((a, b) => a + b, 0) / parts.length }
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .map((r) => r.id)
}

// Who leads right now in the season that started on opening night.
export function actualResults(state: PooleanState, from: string, to?: string, before = ""): Actual {
  const rows = awardRace(seasonFrom(state, from, to))
  const lead = (key: string) => rows.find((r) => r.key === key)?.leaders[0]?.ids
  const duo = lead("best-duo")
  return { mvp: lead("mvp")?.[0], dpoy: lead("dpoy")?.[0], mip: lead("mip")?.[0], duo: duo && duo.length === 2 ? duoKey(duo[0], duo[1]) : undefined, top3: actualOrder(state, from, to).slice(0, 3), jumps: jumpers(actualOrder(state, before, from), actualOrder(state, from, to)) }
}

export interface PastSeason {
  season: string
  picks?: { voter: string; points: number }
}

// Finished seasons, newest first: each one runs from its opening night to the next. A season is finished once a later
// opening night has been set. Each gets its best set of predictions.
export function pastSeasons(state: PooleanState, all: (Entry & { season: string })[]): PastSeason[] {
  // One per summer, from its first night: the earliest of the dates it was known by and the first game played in it.
  const dates = [...all.map((e) => e.season), ...(state.openingNight?.date ? [state.openingNight.date] : [])]
  const keys = [...new Set(dates.map(yearOf))].sort().map((y) => [...dates, ...state.games.filter((g) => !g.test).map((g) => g.date || "")].filter((d) => yearOf(d) === y).sort()[0])
  return keys
    .slice(0, -1)
    .map((season, i) => {
      const next = keys[i + 1]
      const entries = entriesOf(all, season)
      const best = scorePredictions(entries, actualResults(state, season, next, keys[i - 1] ?? ""))[0]
      return { season, picks: best && best.points > 0 ? best : undefined }
    })
    .filter((p) => p.picks)
    .reverse()
}

// Points for each entry: an award called right is worth 2, a top three spot exactly right 3, a top three pick in the
// wrong spot 1, and a player who really made a jump 2. Best first.
export function scorePredictions(entries: Entry[], actual: Actual): { voter: string; points: number }[] {
  return entries
    .map((e) => {
      let points = 0
      for (const { key } of AWARD_PICKS) if (e.picks[key] && e.picks[key] === actual[key]) points += AWARD_POINTS
      if (e.picks.duo && e.picks.duo === actual.duo) points += AWARD_POINTS
      ;(e.picks.top3 ?? []).forEach((id, i) => {
        if (actual.top3[i] === id) points += EXACT_POINTS
        else if (actual.top3.includes(id)) points += TOP3_POINTS
      })
      for (const id of new Set(e.picks.jumps ?? [])) if (actual.jumps.includes(id)) points += JUMP_POINTS
      return { voter: e.voter, points }
    })
    .sort((a, b) => b.points - a.points)
}
