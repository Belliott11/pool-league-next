import { allResults, oldGames } from "@/lib/hallOfFame"
import { nightGrade } from "@/lib/nightReport"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// A player's summer as a calendar (asked 2026-12-21): every night the league played that summer, the player's record that night, and the
// night grade on filmed nights they played, so showing up and form read together. Every result counts whatever the filters, like records
// (the old site's list, then this site's games).

export interface CalNight {
  date: string
  played: boolean
  w: number
  l: number
  grade: string | null // filmed nights they played that have a grade (a first filmed night has none)
  filmed: boolean
}
export interface CalMonth { month: string; nights: CalNight[] } // month "2026-07"
export interface SummerCalendar { year: string; years: string[]; months: CalMonth[]; played: number; nights: number; w: number; l: number }

export function summerYears(state: PooleanState, pid: string, old: RealGame[] = oldGames()): string[] {
  const ys = new Set<string>()
  for (const r of allResults(state, old)) if (r.won.includes(pid) || r.lost.includes(pid)) ys.add(r.date.slice(0, 4))
  return [...ys].sort()
}

export function summerCalendar(state: PooleanState, pid: string, year?: string, old: RealGame[] = oldGames()): SummerCalendar | null {
  const years = summerYears(state, pid, old)
  const y = year && years.includes(year) ? year : years.at(-1)
  if (!y) return null
  const byDate = new Map<string, CalNight>()
  for (const r of allResults(state, old)) {
    if (!r.date.startsWith(y)) continue
    const n = byDate.get(r.date) ?? byDate.set(r.date, { date: r.date, played: false, w: 0, l: 0, grade: null, filmed: false }).get(r.date)!
    if (r.won.includes(pid)) { n.played = true; n.w++ }
    if (r.lost.includes(pid)) { n.played = true; n.l++ }
  }
  const filmed = new Set(state.games.filter((g) => g.scoringEvents.length > 0 && !g.test && !g.liveInProgress && (g.teamA.includes(pid) || g.teamB.includes(pid))).map((g) => g.date))
  for (const n of byDate.values()) {
    if (!n.played || !filmed.has(n.date)) continue
    n.filmed = true
    n.grade = nightGrade(state, pid, n.date)?.grade ?? null
  }
  const nights = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  const months: CalMonth[] = []
  for (const n of nights) {
    const m = n.date.slice(0, 7)
    if (months.at(-1)?.month !== m) months.push({ month: m, nights: [] })
    months.at(-1)!.nights.push(n)
  }
  const mine = nights.filter((n) => n.played)
  return { year: y, years, months, played: mine.length, nights: nights.length, w: mine.reduce((a, n) => a + n.w, 0), l: mine.reduce((a, n) => a + n.l, 0) }
}
