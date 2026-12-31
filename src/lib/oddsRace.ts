import { matchups } from "@/lib/evenTeams"
import { readySummers } from "@/lib/lastSummer"
import type { PooleanState } from "@/lib/types"

// Wins against the odds (asked 2026-12-31): each player's wins less the wins the pre-game odds expected of them, added up night by night
// through a summer. A 70% favourite who wins gains 0.3 and one who loses drops 0.7, so beating long odds counts for more. The odds are
// called from earlier nights only (`matchups`), so results before the first call are left out. Every called result counts whatever the
// Filters, like records.

export const MIN_GAMES = 8 // called games that summer before a player gets a line
export const LUCK_Z = 1.28 // the middle 80% of what luck alone gives

export interface OddsLine {
  id: string
  w: number
  l: number
  expected: number // wins the odds expected
  over: number // wins less expected
  luck: number // how far luck alone moves it, either way, four times in five
  line: number[] // `over` after each night
}
export interface OddsRace { year: string; years: string[]; dates: string[]; lines: OddsLine[] }

export function oddsRace(state: PooleanState, year?: string): OddsRace | null {
  const called = matchups(state).filter((m) => m.pA !== null)
  const years = readySummers(called.map((m) => ({ date: m.date, ids: [...m.a, ...m.b] })), MIN_GAMES)
  const y = year && years.includes(year) ? year : years.at(-1)
  if (!y) return null
  const rows = called.filter((m) => m.date.startsWith(y))
  const dates = [...new Set(rows.map((m) => m.date))].sort()
  const at = new Map(dates.map((d, i) => [d, i]))
  const per = new Map<string, { w: number; l: number; expected: number; varies: number; step: number[] }>()
  const add = (id: string, date: string, p: number, won: boolean) => {
    const r = per.get(id) ?? per.set(id, { w: 0, l: 0, expected: 0, varies: 0, step: dates.map(() => 0) }).get(id)!
    if (won) r.w++
    else r.l++
    r.expected += p
    r.varies += p * (1 - p)
    r.step[at.get(date)!] += (won ? 1 : 0) - p
  }
  for (const m of rows) {
    for (const id of m.a) add(id, m.date, m.pA!, m.winner === "A")
    for (const id of m.b) add(id, m.date, 1 - m.pA!, m.winner === "B")
  }
  const lines = [...per]
    .filter(([, r]) => r.w + r.l >= MIN_GAMES)
    .map(([id, r]): OddsLine => {
      let sum = 0
      return { id, w: r.w, l: r.l, expected: r.expected, over: r.w - r.expected, luck: LUCK_Z * Math.sqrt(r.varies), line: r.step.map((s) => (sum += s)) }
    })
    .sort((a, b) => b.over - a.over || a.id.localeCompare(b.id))
  return { year: y, years, dates, lines }
}

export const beyondLuck = (l: OddsLine) => Math.abs(l.over) > l.luck

/** One player's line in words, written with they (`forPlayer` turns it). */
export function oddsWords(l: OddsLine): string {
  const gap = Math.abs(l.over)
  const n = gap.toFixed(1)
  const start = `They won ${l.w} of ${l.w + l.l} when the odds expected ${l.expected.toFixed(1)}`
  if (gap < 0.5) return `${start}, so almost exactly what was expected.`
  return `${start}, ${n} ${l.over > 0 ? "more" : "fewer"}. ${beyondLuck(l) ? `Luck alone usually stays within ${l.luck.toFixed(1)}, so this is more than that.` : `Luck alone can do that: it usually moves it up to ${l.luck.toFixed(1)}.`}`
}
