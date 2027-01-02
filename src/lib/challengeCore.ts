import { goalDef, goalSeason, seasonGames, type GoalKind } from "@/lib/goalDefs"
import { today } from "@/lib/fantasy"
import type { PooleanState } from "@/lib/types"

// Challenges between two players (asked 2027-01-01): "more points a game than you this summer". One sends it, the other accepts or turns it
// down, and from the day it is accepted both pages show who is ahead. Saved in `challenges` (supabase/challenges.sql), shared by both sites;
// the score is always worked out from the league data here, never saved. The kinds are summer goals' own numbers (goalDefs.ts); the list in
// supabase/challenges.sql must match.
export const CHALLENGES: { kind: GoalKind; group: string; what: string }[] = [
  { kind: "ppg", group: "Scoring", what: "More points a game" },
  { kind: "threes", group: "Scoring", what: "More 3s made" },
  { kind: "gamePts", group: "Scoring", what: "Bigger best game" },
  { kind: "ts", group: "Scoring", what: "Better true shooting" },
  { kind: "threePct", group: "Scoring", what: "Better from 3" },
  { kind: "apg", group: "The ball", what: "More assists a game" },
  { kind: "tovpg", group: "The ball", what: "Fewer turnovers a game" },
  { kind: "rpg", group: "The ball", what: "More rebounds a game" },
  { kind: "stocks", group: "Defense", what: "More steals and blocks a game" },
  { kind: "stopsPg", group: "Defense", what: "More stops a game" },
  { kind: "twoWay", group: "Winning", what: "Better Two-Way a game" },
  { kind: "wins", group: "Winning", what: "More games won" },
  { kind: "winPct", group: "Winning", what: "Better win rate" },
]
export const CHALLENGE_GROUPS = [...new Set(CHALLENGES.map((c) => c.group))]
export const challengeDef = (k: string) => CHALLENGES.find((c) => c.kind === k) ?? null

export type ChallengeStatus = "open" | "accepted" | "declined" | "withdrawn" | "ended"
export interface Challenge { id: string; season: string; from: string; to: string; kind: GoalKind; status: ChallengeStatus; starts: string | null; at: string }

/** A row as the database gives it; null when this copy of the page does not know its kind. */
export function readChallenge(r: Record<string, unknown>): Challenge | null {
  const kind = String(r.kind)
  if (!challengeDef(kind)) return null
  return { id: String(r.id), season: String(r.season), from: String(r.from_player), to: String(r.to_player), kind: kind as GoalKind, status: String(r.status) as ChallengeStatus, starts: r.starts ? String(r.starts) : null, at: String(r.created_at ?? "") }
}

const SHOWN: ChallengeStatus[] = ["accepted", "open"]
/** What a page shows, running ones first: on your own, what waits for an answer as well; on anyone else's, only what was accepted. */
export function shownFor(all: Challenge[], pid: string, season: string, own: boolean): Challenge[] {
  return all
    .filter((c) => c.season === season && (c.from === pid || c.to === pid) && (c.status === "accepted" || (own && c.status === "open")))
    .sort((a, b) => Number(b.status === "open" && b.to === pid) - Number(a.status === "open" && a.to === pid) || SHOWN.indexOf(a.status) - SHOWN.indexOf(b.status) || a.at.localeCompare(b.at))
}
/** Waiting for this player's answer. */
export const waitingFor = (all: Challenge[], me: string, season: string) => all.filter((c) => c.status === "open" && c.to === me && c.season === season)
/** Already on between the two, either way round. */
export const onAlready = (all: Challenge[], a: string, b: string, kind: string, season: string) =>
  all.some((c) => c.season === season && c.kind === kind && SHOWN.includes(c.status) && ((c.from === a && c.to === b) || (c.from === b && c.to === a)))

export interface Score {
  from: number | null
  to: number | null
  shown: [string, string]
  share: [number, number] // bar lengths, the longer one 1
  leader: string | null // null while even, or nobody has a number
  counts: boolean // both have enough games or shots
  final: boolean
  line: string
}

export function challengeScore(state: PooleanState, c: Challenge, name: (id: string) => string, day = today()): Score {
  const def = goalDef(c.kind)!
  const games = seasonGames(state, c.season).filter((g) => !c.starts || g.date >= c.starts)
  const [a, b] = [def.value(games, c.from), def.value(games, c.to)]
  const has = (x: { value: number | null; n: number }) => (x.n ? x.value : null)
  const [from, to] = [has(a), has(b)]
  const show = (v: number | null) => (v === null ? "-" : def.pct ? `${Math.round(v)}%` : Number.isInteger(v) ? String(v) : v.toFixed(1))
  const shown: [string, string] = [show(from), show(to)]
  const min = Math.max(1, def.min), counts = a.n >= min && b.n >= min
  const final = day.slice(0, 4) > c.season
  const leader = from === null || to === null || shown[0] === shown[1] ? null : (def.low ? from < to : from > to) ? c.from : c.to
  const top = Math.max(from ?? 0, to ?? 0)
  const unit = def.of === "shots" ? "shots" : "games"
  const line = from === null && to === null
    ? final ? "Nobody played enough to settle it." : c.starts && !games.length ? "Counts from your next game." : "Nothing to count yet."
    : !counts ? (final ? "Not enough to settle it." : `Needs ${min} ${min === 1 ? unit.slice(0, -1) : unit} each to count.`)
    : leader ? `${name(leader)} ${final ? "won it" : "is ahead"}.` : final ? "It finished even." : "Dead even."
  return { from, to, shown, share: [from, to].map((v) => (top > 0 ? Math.max(0, v ?? 0) / top : 0)) as [number, number], leader: counts ? leader : null, counts, final, line }
}
export const challengeSeason = goalSeason

/** What a refused challenge says. */
export const REFUSED: Record<string, string> = {
  same: "You two already have that one going.",
  full: "That is five challenges going at once. Finish or call off one first.",
  no: "That did not send. Try again.",
}
