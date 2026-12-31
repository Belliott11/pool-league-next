import { allResults, oldGames } from "@/lib/hallOfFame"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Tug of war (asked 2026-12-31): two players' games on opposite teams in order, the lead moving one step toward whoever won each. On Settle
// it. Every result on record, whatever the Filters, so it ends on the record printed above it.

export const MIN_MEETINGS = 3
export const MIN_STREAK = 3 // wins in a row worth saying

export interface Pull { date: string; aWon: boolean; lead: number; won: string[]; lost: string[] } // lead: a's wins less b's after this game
export interface Tug {
  steps: Pull[]
  w: [number, number]
  since: number | null // the game (from 1) the leader went in front for good; null when level
  changes: number // times the lead passed from one to the other
  streak: { a: boolean; n: number } | null // the longest run of wins; null under MIN_STREAK or when both share it
}

export function tugOfWar(state: PooleanState, a: string, b: string, old: RealGame[] = oldGames()): Tug | null {
  const steps: Pull[] = []
  let lead = 0
  for (const g of allResults(state, old)) {
    const aWon = g.won.includes(a) && g.lost.includes(b)
    if (!aWon && !(g.won.includes(b) && g.lost.includes(a))) continue
    lead += aWon ? 1 : -1
    steps.push({ date: g.date, aWon, lead, won: g.won, lost: g.lost })
  }
  if (steps.length < MIN_MEETINGS) return null
  let changes = 0, side = 0, run = 0
  const best = [0, 0]
  steps.forEach((s, i) => {
    const now = Math.sign(s.lead)
    if (now && side && now !== side) changes++
    if (now) side = now
    run = i && steps[i - 1].aWon === s.aWon ? run + 1 : 1
    const k = s.aWon ? 0 : 1
    best[k] = Math.max(best[k], run)
  })
  const won = steps.filter((s) => s.aWon).length
  const n = Math.max(...best)
  return {
    steps,
    w: [won, steps.length - won],
    since: lead === 0 ? null : steps.map((s) => s.lead).lastIndexOf(0) + 2, // 1 when they were never level after a game
    changes,
    streak: n >= MIN_STREAK && best[0] !== best[1] ? { a: best[0] > best[1], n } : null,
  }
}

export function tugWords(t: Tug, a: string, b: string): string {
  const [x, y] = t.w
  const ahead = x > y ? a : b
  const lead = t.since === null ? `Level at ${x}-${y} after ${t.steps.length} games.` : `${ahead} leads ${Math.max(x, y)}-${Math.min(x, y)}, ${t.since === 1 ? "in front from the first game" : `in front for good from game ${t.since} of ${t.steps.length}`}.`
  const swap = t.changes ? ` The lead changed hands ${t.changes === 1 ? "once" : t.changes === 2 ? "twice" : `${t.changes} times`}.` : ""
  const run = t.streak ? ` Longest run: ${t.streak.a ? a : b}, ${t.streak.n} in a row.` : ""
  return lead + swap + run
}
