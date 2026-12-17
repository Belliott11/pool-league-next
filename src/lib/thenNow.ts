import { assistedShare, endings, hash, playGame, profiles, type DreamGame, type Profile } from "@/lib/dreamMatchup"
import { currentForm, RANGE_Z } from "@/lib/form"
import { DEFAULT_TARGET } from "@/lib/live"
import { ballRates, gapFor } from "@/lib/liveBall"
import { winChanceWith } from "@/lib/winsAdded"
import type { PooleanState } from "@/lib/types"

// Then against now (asked 2026-12-17; page #/games/then/<ben~now,zach~peak>.<ben~start>): a dream matchup across time. Each player
// comes in up to three versions from their form rating (form.ts, Points added a game followed game by game): now, after their latest
// game; their start, after their first START games; and their peak, the highest rating after that (only when it beats both). Teams are even in size, since the form rating is against an average player and says nothing about an extra one. Team A's
// chance is the gap in summed form through winChanceWith (the same race to the target Wins added uses), with a range from each rating's
// uncertainty. One game is played out like the dream matchup's, each version's shots, passes and misses drawn from the games up to
// that version's date.

export const START = 3
export const MIN_GAMES = 3
export type When = "now" | "peak" | "start"
export interface Version { key: string; id: string; when: When; date: string; games: number; mean: number; sd: number }
type Point = { date: string; mean: number; sd: number }

export function versionsOf(id: string, history: Point[]): Version[] {
  if (history.length < MIN_GAMES) return []
  const at = (i: number, when: When): Version => ({ key: `${id}~${when}`, id, when, date: history[i].date, games: i + 1, mean: history[i].mean, sd: history[i].sd })
  const last = history.length - 1
  const out = [at(last, "now")]
  const start = START - 1
  let peak = -1
  for (let i = start + 1; i < last; i++) if (peak < 0 || history[i].mean > history[peak].mean) peak = i
  const hasStart = last - start >= 3
  if (peak >= 0 && history[peak].mean > history[last].mean && (!hasStart || history[peak].mean > history[start].mean)) out.push(at(peak, "peak"))
  if (hasStart) out.push(at(start, "start"))
  return out
}

export interface EraChance { chance: number; range: [number, number]; gap: number }
export function eraChance(a: Version[], b: Version[], target: number): EraChance | null {
  if (!a.length || a.length !== b.length) return null
  const keys = [...a, ...b].map((v) => v.key)
  if (new Set(keys).size !== keys.length) return null
  const gap = a.reduce((s, v) => s + v.mean, 0) - b.reduce((s, v) => s + v.mean, 0)
  const sd = Math.sqrt([...a, ...b].reduce((s, v) => s + v.sd * v.sd, 0))
  return { chance: winChanceWith(gap, target), range: [winChanceWith(gap - RANGE_Z * sd, target), winChanceWith(gap + RANGE_Z * sd, target)], gap }
}

export const eraKey = (a: string[], b: string[]) => `${a.join(",")}.${b.join(",")}`
export function parseEraKey(key: string, known: Set<string>): [string[], string[]] {
  const [x = "", y = ""] = key.split(".")
  const side = (s: string) => [...new Set(s.split(",").filter((k) => known.has(k)))]
  const a = side(x)
  return [a, side(y).filter((k) => !a.includes(k))]
}

const kept = new WeakMap<PooleanState, Map<string, Version>>()
/** Every player's versions, by key. */
export function allVersions(state: PooleanState): Map<string, Version> {
  const was = kept.get(state)
  if (was) return was
  const out = new Map<string, Version>()
  for (const r of currentForm(state).rows) for (const v of versionsOf(r.id, r.history)) out.set(v.key, v)
  kept.set(state, out)
  return out
}

export interface ThenNow extends EraChance { target: number; game: DreamGame }
export function thenNow(state: PooleanState, a: string[], b: string[], again = 0): ThenNow | null {
  const all = allVersions(state)
  const va = a.map((k) => all.get(k)).filter((v): v is Version => !!v)
  const vb = b.map((k) => all.get(k)).filter((v): v is Version => !!v)
  const target = DEFAULT_TARGET
  const c = eraChance(va, vb, target)
  if (!c) return null
  // Each version plays like they did in the games up to its date.
  const byDate = new Map<string, Map<string, Profile>>()
  const prof = new Map<string, Profile>()
  for (const v of [...va, ...vb]) {
    let p = byDate.get(v.date)
    if (!p) byDate.set(v.date, (p = profiles({ ...state, games: state.games.filter((g) => (g.date || "") <= v.date) })))
    const got = p.get(v.id)
    if (got) prof.set(v.key, { ...got, id: v.key })
  }
  const rates = ballRates(state)
  const pre = Math.min(0.97, Math.max(0.03, c.chance))
  const gap = gapFor(target, pre, rates)
  const game = playGame(a, b, rates.p + gap, rates.p - gap, rates, prof, assistedShare(state), target, hash(`then|${eraKey(a, b)}|${again}`), endings(state))
  return { ...c, target, game }
}
