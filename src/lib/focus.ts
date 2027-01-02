import { GUARDED_LEVELS, OPEN_LEVELS } from "@/lib/guardedShooting"
import { filmedGames } from "@/lib/filmed"
import { goalDef, type GoalKind } from "@/lib/goalDefs"
import { defendersOf } from "@/lib/matchupRecord"
import { normalGames } from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Your one thing (asked 2027-01-01): one thing you choose to work on, and after each filmed night how it went against your own number from
// before it. It stays on until you change it. Kept on the phone that chose it (focusStore.ts). Every filmed game counts whatever the
// Filters, like the rest of the night report.

export type FocusKey = "close" | "three" | "fewer3" | "oob" | "points" | "passes" | "badPass" | "tov" | "boards" | "contest" | "front" | "stops" | "stocks"
interface Sum { value: number | null; n: number } // percentages are 0 to 100, n is shots; else a game, n is games
export interface FocusDef { key: FocusKey; group: string; name: string; pct: boolean; low?: boolean; noun: string; value: (games: Game[], pid: string) => Sum }

const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
const shots = (gs: Game[], pid: string) => gs.flatMap((g) => g.scoringEvents.filter((e) => e.scorerId === pid && isShot(e)))
const share = (hit: number, n: number): Sum => ({ value: n ? (100 * hit) / n : null, n })
const goal = (k: GoalKind) => goalDef(k)!.value
/** Shots they guarded with a contest level logged. */
const faced = (gs: Game[], pid: string) => gs.flatMap((g) => g.scoringEvents.filter((e) => isShot(e) && !!e.contestLevel && defendersOf(g, e).includes(pid)))
const KNOWN = [...OPEN_LEVELS, ...GUARDED_LEVELS]

export const FOCUSES: FocusDef[] = [
  { key: "close", group: "Scoring", name: "Finish close shots", pct: true, noun: "close shots made", value: goal("closePct") },
  { key: "three", group: "Scoring", name: "Hit more 3s", pct: true, noun: "3s made", value: goal("threePct") },
  { key: "fewer3", group: "Scoring", name: "Take fewer 3s", pct: true, low: true, noun: "shots were 3s", value: (gs, p) => { const all = shots(gs, p); return share(all.filter((e) => e.points === 3).length, all.length) } },
  { key: "oob", group: "Scoring", name: "Fewer misses out of bounds", pct: false, low: true, noun: "misses out of bounds", value: goal("oobpg") },
  { key: "points", group: "Scoring", name: "Score more", pct: false, noun: "points", value: goal("ppg") },
  { key: "passes", group: "The ball", name: "Find teammates", pct: false, noun: "assists", value: goal("apg") },
  {
    key: "badPass", group: "The ball", name: "No bad passes", pct: false, low: true, noun: "bad passes",
    value: (gs, p) => {
      const mine = gs.filter((g) => g.teamA.includes(p) || g.teamB.includes(p)), length = normalGames(mine)
      const n = mine.reduce((s, g) => s + g.turnoverEvents.filter((t) => t.playerId === p && !t.missEventId && t.turnoverType === "badPass").length, 0)
      return { value: length ? n / length : null, n: mine.length }
    },
  },
  { key: "tov", group: "The ball", name: "Fewer turnovers", pct: false, low: true, noun: "turnovers", value: goal("tovpg") },
  { key: "boards", group: "The ball", name: "Get on the boards", pct: false, noun: "rebounds", value: goal("rpg") },
  { key: "contest", group: "Defense", name: "Get a hand up", pct: true, noun: "shots you guarded had a hand up", value: (gs, p) => { const f = faced(gs, p).filter((e) => KNOWN.includes(e.contestLevel!)); return share(f.filter((e) => GUARDED_LEVELS.includes(e.contestLevel!)).length, f.length) } },
  { key: "front", group: "Defense", name: "Stay in front", pct: true, low: true, noun: "shots you guarded got past you", value: (gs, p) => { const f = faced(gs, p); return share(f.filter((e) => e.contestLevel === "beat").length, f.length) } },
  { key: "stops", group: "Defense", name: "Force misses", pct: false, noun: "stops", value: goal("stopsPg") },
  { key: "stocks", group: "Defense", name: "Steals and blocks", pct: false, noun: "steals and blocks", value: goal("stocks") },
]
export const FOCUS_GROUPS = [...new Set(FOCUSES.map((f) => f.group))]
export const focusDef = (k: string) => FOCUSES.find((f) => f.key === k) ?? null

// The scouting report's Work on lines, as things to choose.
const FROM_SCOUTING: Record<string, FocusKey> = {
  "Finishing close shots": "close", "Finishing at the rim": "close", "Shooting off the 3 point line": "three", "Deep threes": "three", Scoring: "points", Rebounding: "boards",
  Passing: "passes", Steals: "stocks", "Live-ball turnovers": "tov", "Staying in front": "front", "Contesting shots": "contest",
}
export const focusFrom = (labels: string[]): FocusKey | null => labels.map((l) => FROM_SCOUTING[l]).find(Boolean) ?? null

export const MIN_SHOTS = 3 // that night
const MIN_BEFORE = 5 // shots going in
const NEAR_PCT = 5
const NEAR_GAME = 0.3

export type FocusResult = "better" | "same" | "notYet" | "thin"
export const RESULT_WORDS: Record<FocusResult, string> = { better: "Better", same: "About as usual", notYet: "Not yet", thin: "Too few to tell" }
export interface FocusNight { key: FocusKey; date: string; result: FocusResult; text: string; streak: number }

export interface Pick { key: FocusKey | ""; day: string } // "" took it off
/** Your one thing on a day: the last one chosen by then. */
export function focusOn(picks: Pick[], day: string): FocusDef | null {
  const p = picks.filter((x) => x.day <= day).at(-1)
  return p ? focusDef(p.key) : null
}
/** A change on the same day replaces that day's. */
export const addPick = (picks: Pick[], key: FocusKey | "", day: string): Pick[] => [...picks.filter((p) => p.day !== day), { key, day }].slice(-40)

const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

function judge(mine: Game[], pid: string, f: FocusDef, date: string): { result: FocusResult; text: string } {
  const now = f.value(mine.filter((g) => g.date === date), pid), was = f.value(mine.filter((g) => g.date < date), pid)
  const got = f.pct ? `${Math.round(((now.value ?? 0) * now.n) / 100)} of ${now.n} ${f.noun}` : `${num(now.value ?? 0)} ${f.noun} a game`
  if (now.value === null || (f.pct && now.n < MIN_SHOTS)) return { result: "thin", text: now.n ? `${got}.` : "Nothing to count that night." }
  if (was.value === null || (f.pct && was.n < MIN_BEFORE)) return { result: "thin", text: `${got}. Not enough from before to set it against.` }
  const gain = (now.value - was.value) * (f.low ? -1 : 1)
  const text = f.pct ? `${got}, ${Math.round(now.value)}%. It was ${Math.round(was.value)}% before.` : `${got}. It was ${num(was.value)} before.`
  return { result: Math.abs(gain) < (f.pct ? NEAR_PCT : NEAR_GAME) ? "same" : gain > 0 ? "better" : "notYet", text }
}

/** How your one thing went on a filmed night, and how many nights in a row it has been better. Null when none was chosen by then. */
export function focusNight(state: PooleanState, pid: string, picks: Pick[], date: string): FocusNight | null {
  const f = focusOn(picks, date)
  if (!f) return null
  const mine = filmedGames(state).filter((g) => g.teamA.includes(pid) || g.teamB.includes(pid))
  const nights = [...new Set(mine.map((g) => g.date))].filter((d) => d <= date && focusOn(picks, d)?.key === f.key).sort()
  if (!nights.includes(date)) return null
  const all = nights.map((d) => judge(mine, pid, f, d))
  let streak = 0
  while (streak < all.length && all[all.length - 1 - streak].result === "better") streak++
  return { key: f.key, date, ...all[all.length - 1], streak }
}

/** Whether to ask "keep it or change it": a night has been filmed since it was last chosen or kept. */
export const askAgain = (picks: Pick[], lastNight: string | undefined) => !!lastNight && !!picks.at(-1)?.key && picks.at(-1)!.day <= lastNight
