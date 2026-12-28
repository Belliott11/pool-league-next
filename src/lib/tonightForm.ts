import { nightOrder } from "@/lib/fatigue"
import { backtestPick } from "@/lib/matchup"
import { playerLine } from "@/lib/nightRecap"
import { realSeasonsInOrder } from "@/lib/real"
import type { Game, PooleanState } from "@/lib/types"

// How tonight is going, for fair teams (Ben, 2026-12-28: "can days performance effect balanced teams", "even though we only have points",
// "do however much it helps"). At a party there is no film, only who won and who scored, so a player's night is two numbers: winning more
// than the odds said they would, and scoring more than an even share of the game's points. How much each one moves the odds is not picked
// by hand: nightWeights measures how much it would have helped call the past games that had an earlier one the same night.
export const LEAN = 1 // one empty game: a single game is mostly luck
/** No night moves the odds further than this (from even, 82%), so what is known about everyone still counts. */
export const MOST = 1.5
/** How surprising a weight of 1 would be before looking. With little to go on the measured weight stays near zero. */
export const PRIOR_SD = 1

export interface TonightGame { a: string[]; b: string[]; w: "A" | "B"; points: Record<string, number> }
export interface NightWeights { result: number; points: number; games: number }
export interface Night { result: number; points: number }

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))
const logit = (p: number) => Math.log(p / (1 - p))
const sig = (z: number) => 1 / (1 + Math.exp(-z))
const inside = (p: number) => Math.min(0.99, Math.max(0.01, p))

/** Each player's night so far, both numbers from -1 to 1. `before` is Team A's chance going in, null when unknown. */
export function nightsSoFar(games: TonightGame[], before: (g: TonightGame) => number | null): Map<string, Night> {
  const sum = new Map<string, { r: number; p: number; n: number; scored: number }>()
  for (const g of games) {
    const pA = before(g) ?? 0.5
    const all = [...g.a, ...g.b]
    const share = all.reduce((n, id) => n + (g.points[id] ?? 0), 0) / all.length
    for (const id of all) {
      const inA = g.a.includes(id)
      const s = sum.get(id) ?? { r: 0, p: 0, n: 0, scored: 0 }
      s.r += ((g.w === "A") === inA ? 1 : 0) - (inA ? pA : 1 - pA)
      s.n++
      // A game nobody kept score in says nothing about who scored.
      if (share > 0) { s.p += clamp((g.points[id] ?? 0) / share - 1, 1); s.scored++ }
      sum.set(id, s)
    }
  }
  return new Map([...sum].map(([id, s]) => [id, { result: s.r / (s.n + LEAN), points: s.p / (s.scored + LEAN) }]))
}

const gapOf = (a: string[], b: string[], of: (id: string) => number) => a.reduce((n, id) => n + of(id), 0) - b.reduce((n, id) => n + of(id), 0)

/** What each player's night moves a game's odds by, on the log-odds scale. */
export function tonightForm(games: TonightGame[], before: (g: TonightGame) => number | null, w: Pick<NightWeights, "result" | "points">): Map<string, number> {
  return new Map([...nightsSoFar(games, before)].map(([id, n]) => [id, w.result * n.result + w.points * n.points]))
}

/** Team A's chance with tonight counted. */
export function withTonight(pA: number, a: string[], b: string[], form: Map<string, number>): number {
  return sig(logit(inside(pA)) + clamp(gapOf(a, b, (id) => form.get(id) ?? 0), MOST))
}

/** Whose night is moving the odds: up to two each way, the furthest first, only past UP (about two points of win chance). */
export const UP = 0.08
export function nightMovers(form: Map<string, number>, ids: string[]): { up: string[]; down: string[] } {
  const rows = ids.map((id) => ({ id, v: form.get(id) ?? 0 })).sort((x, y) => y.v - x.v)
  return { up: rows.filter((r) => r.v >= UP).slice(0, 2).map((r) => r.id), down: rows.filter((r) => r.v <= -UP).reverse().slice(0, 2).map((r) => r.id) }
}

/** One past game that had an earlier one the same night: the odds from earlier nights, and how the two teams' nights compared going in. */
export interface PastCall { p: number; result: number; points: number; won: boolean }

const STEPS = Array.from({ length: 41 }, (_, i) => i * 0.05)
/** The two weights, zero or more, that would have called these best, leaning to zero by PRIOR_SD. */
export function fitNight(calls: PastCall[]): NightWeights {
  let best = { result: 0, points: 0 }, least = Infinity
  for (const result of STEPS)
    for (const points of STEPS) {
      let loss = (result ** 2 + points ** 2) / (2 * PRIOR_SD ** 2)
      for (const c of calls) {
        const p = inside(sig(logit(inside(c.p)) + clamp(result * c.result + points * c.points, MOST)))
        loss -= Math.log(c.won ? p : 1 - p)
      }
      if (loss < least - 1e-9) (least = loss), (best = { result, points })
    }
  return { ...best, games: calls.length }
}

/** Every past game with an earlier one the same night: the old results, then this site's games where they are not the same ones. */
export function pastCalls(state: PooleanState): PastCall[] {
  type Row = TonightGame & { p: number | undefined }
  const teams = (g: { a: string[]; b: string[] }) => [[...g.a].sort().join(), [...g.b].sort().join()].sort().join("|")
  const nights = new Map<string, Row[]>()
  realSeasonsInOrder().flatMap((s) => s.games).forEach((g, i) => {
    if (g.w !== "A" && g.w !== "B") return
    const row: Row = { a: g.a, b: g.b, w: g.w, points: {}, p: backtestPick({ id: `old-${i}`, date: g.date, teamA: g.a, teamB: g.b } as unknown as Game) }
    nights.set(g.date, [...(nights.get(g.date) ?? []), row])
  })
  for (const date of new Set(state.games.map((g) => g.date))) {
    const own: Row[] = nightOrder(state, date)
      .filter((g) => g.winner === "A" || g.winner === "B")
      .map((g) => ({ a: g.teamA, b: g.teamB, w: g.winner as "A" | "B", points: Object.fromEntries([...g.teamA, ...g.teamB].map((id) => [id, playerLine(g, id).pts])), p: backtestPick(g) }))
    const same = new Set(own.map(teams))
    if (own.length) nights.set(date, [...(nights.get(date) ?? []).filter((g) => !same.has(teams(g))), ...own])
  }
  const out: PastCall[] = []
  for (const rows of nights.values())
    rows.forEach((g, i) => {
      if (!i || g.p === undefined) return
      const f = nightsSoFar(rows.slice(0, i), (x) => (x as Row).p ?? null)
      out.push({ p: g.p, result: gapOf(g.a, g.b, (id) => f.get(id)?.result ?? 0), points: gapOf(g.a, g.b, (id) => f.get(id)?.points ?? 0), won: g.w === "A" })
    })
  return out
}

const cache = new WeakMap<PooleanState, NightWeights>()
export function nightWeights(state: PooleanState): NightWeights {
  let w = cache.get(state)
  if (!w) cache.set(state, (w = fitNight(pastCalls(state))))
  return w
}
