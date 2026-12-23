import { countsForBeatRate } from "@/lib/beatRate"
import { DEFAULT_TARGET } from "@/lib/live"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import { gameTrips, LONG, QUICK, timed, type Kind as TripKind } from "@/lib/tripPace"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Shot mix by time (asked 2026-12-21, "shot mix by time", then "by time of possession" and "person to person"): which shots get taken, as a
// share of every 2 and 3, split three ways: the stage of the game (the leading score before the shot against the game's target, in
// thirds), how long the team had had the ball (tripPace.ts's quick, in between and long trips: only games with every shot timed, no second
// chances), and the night. For the league or one player. Filmed games under the Filters, a player's own outlier games left out, like the
// other shooting cards. Shooting by the score says how well shots go in late; this says which shots are taken.

export const KINDS = ["catch", "drive", "move", "dunk", "heave", "other"] as const
export type Kind = (typeof KINDS)[number]
export const KIND_LABEL: Record<Kind, string> = { catch: "Catch and shoot", drive: "Drive", move: "Own move", dunk: "Dunk", heave: "Deep heave", other: "Not marked" }
export const SPLITS = ["stage", "trip", "night"] as const
export type Split = (typeof SPLITS)[number]
export const SPLIT_LABEL: Record<Split, string> = { stage: "Stage of the game", trip: "Time on the ball", night: "Night by night" }
export const STAGES = ["early", "middle", "late"] as const
export type Stage = (typeof STAGES)[number]
export const STAGE_LABEL: Record<Stage, string> = { early: "First third", middle: "Middle third", late: "Last third" }
const TRIPS = ["quick", "middle", "long"] as const satisfies readonly TripKind[]
export const TRIP_LABEL: Record<TripKind, string> = { quick: `Under ${QUICK} s`, middle: `${QUICK} to ${LONG} s`, long: `${LONG} s or more` }
export const MIN_SHOTS = 20 // a player is listed once they have this many shots
export const MIN_SLICE = 4 // fewer than this in one slice says nothing, so no bar
export const THIN = 12 // fewer than this is an early read (italics)

export interface Slice { key: string; label: string; shots: number; kinds: Record<Kind, number>; threes: number; points: number }
export type Mix = Record<Split, Slice[]> & { shots: number }

const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
// A dunk is a dunk however they got there; the rest go by the shot type marked in stat entry.
export const kindOf = (e: ScoringEvent): Kind =>
  e.dunk ? "dunk" : e.shotType === "catchAndShoot" ? "catch" : e.shotType === "drive" ? "drive" : e.shotType === "move" ? "move" : e.shotType === "deepHeave" ? "heave" : "other"
const slice = (key: string, label: string): Slice => ({ key, label, shots: 0, kinds: { catch: 0, drive: 0, move: 0, dunk: 0, heave: 0, other: 0 }, threes: 0, points: 0 })
const add = (s: Slice, e: ScoringEvent) => {
  s.shots++
  s.kinds[kindOf(e)]++
  if (e.points === 3) s.threes++
  if (e.made !== false) s.points += e.points
}

const stages = new WeakMap<Game, Map<string, Stage>>()
// Each 2 and 3's stage of the game, in logged order, or video order when every shot has a time.
export function stagesOf(g: Game): Map<string, Stage> {
  const have = stages.get(g)
  if (have) return have
  const evs = [...g.scoringEvents]
  if (evs.every((e) => typeof e.videoTime === "number")) evs.sort((x, y) => x.videoTime! - y.videoTime!)
  const target = Number(g.liveTarget) > 0 ? Number(g.liveTarget) : DEFAULT_TARGET
  const out = new Map<string, Stage>()
  let a = 0
  let b = 0
  for (const e of evs) {
    const side = g.teamA.includes(e.scorerId) ? "A" : g.teamB.includes(e.scorerId) ? "B" : null
    const f = Math.max(a, b) / target
    if (side && isShot(e)) out.set(e.id, f < 1 / 3 ? "early" : f < 2 / 3 ? "middle" : "late")
    if (e.made === false) continue
    if (side === "A") a += e.points
    if (side === "B") b += e.points
  }
  stages.set(g, out)
  return out
}

// The league's mix, or one player's. Every night the league filmed is listed for a player too, with no shots when they had none.
export function shotMix(state: PooleanState, pid?: string): Mix {
  const games = (pid ? qualifyingGamesForPlayer(state, pid) : state.games).filter(countsForBeatRate)
  const st = STAGES.map((k) => slice(k, STAGE_LABEL[k]))
  const tr = TRIPS.map((k) => slice(k, TRIP_LABEL[k]))
  const dates = [...new Set(state.games.filter(countsForBeatRate).map((g) => g.date || ""))].filter(Boolean).sort()
  const nights = dates.map((d) => slice(d, d))
  let shots = 0
  for (const g of games) {
    const mine = (e: ScoringEvent) => isShot(e) && (!pid || e.scorerId === pid)
    const stage = stagesOf(g)
    const night = nights.find((n) => n.key === g.date)
    for (const e of g.scoringEvents) {
      const s = stage.get(e.id) // none for a scorer who is on neither team
      if (!mine(e) || !s) continue
      shots++
      add(st[STAGES.indexOf(s)], e)
      if (night) add(night, e)
    }
    if (timed(g)) for (const t of gameTrips(g).shots) if (mine(t.e)) add(tr[TRIPS.indexOf(t.kind)], t.e)
  }
  return { stage: st, trip: tr, night: nights, shots }
}

export interface MixBoard { league: Mix; players: { id: string; mix: Mix }[] }
// The league and every player with enough shots, most shots first.
export function mixBoard(state: PooleanState): MixBoard {
  const players = state.players
    .map((p) => ({ id: p.id, mix: shotMix(state, p.id) }))
    .filter((x) => x.mix.shots >= MIN_SHOTS)
    .sort((a, b) => b.mix.shots - a.mix.shots || a.id.localeCompare(b.id))
  return { league: shotMix(state), players }
}

export const share = (s: Slice, k: Kind) => (s.shots ? s.kinds[k] / s.shots : 0)
export const threeShare = (s: Slice) => (s.shots ? s.threes / s.shots : 0)

// The kind of shot whose share moves most between the first and last slices with enough shots.
export function biggestMove(slices: Slice[]): { kind: Kind; from: Slice; to: Slice } | null {
  const ok = slices.filter((s) => s.shots >= MIN_SLICE)
  if (ok.length < 2) return null
  const from = ok[0]
  const to = ok[ok.length - 1]
  const kind = [...KINDS].filter((k) => k !== "other").sort((x, y) => Math.abs(share(to, y) - share(from, y)) - Math.abs(share(to, x) - share(from, x)))[0]
  return Math.abs(share(to, kind) - share(from, kind)) < 0.03 ? null : { kind, from, to }
}
