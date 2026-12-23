import { allResults, oldGames } from "@/lib/hallOfFame"
import { raceYears } from "@/lib/winRace"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Who showed up (2026-12-23): every player down the side, every night of a summer along the top, and each one's record that night. A
// player's own summer has the same record night by night; this is the whole league on one picture. Every result counts whatever the Filters.

export interface TurnoutRow {
  id: string
  nights: ({ w: number; l: number } | null)[] // null when they did not play that night
  came: number
  w: number
  l: number
  run: number // most nights in a row
}
export interface Turnout {
  year: string
  years: string[]
  dates: string[]
  games: number[] // games played each night
  there: number[] // players there each night
  rows: TurnoutRow[]
}

export function turnout(state: PooleanState, year?: string, old: RealGame[] = oldGames()): Turnout | null {
  const years = raceYears(state, old)
  const y = year && years.includes(year) ? year : years.at(-1)
  if (!y) return null
  const results = allResults(state, old).filter((r) => r.date.startsWith(y))
  const dates = [...new Set(results.map((r) => r.date))].sort()
  const at = new Map(dates.map((d, i) => [d, i]))
  const games = dates.map(() => 0)
  const per = new Map<string, TurnoutRow["nights"]>()
  const night = (id: string, i: number) => {
    const row = per.get(id) ?? per.set(id, dates.map(() => null)).get(id)!
    return (row[i] ??= { w: 0, l: 0 })
  }
  for (const r of results) {
    const i = at.get(r.date)!
    games[i]++
    for (const id of r.won) night(id, i).w++
    for (const id of r.lost) night(id, i).l++
  }
  const rows = [...per].map(([id, nights]): TurnoutRow => {
    let run = 0
    let best = 0
    for (const n of nights) best = Math.max(best, (run = n ? run + 1 : 0))
    return { id, nights, came: nights.filter(Boolean).length, w: nights.reduce((s, n) => s + (n?.w ?? 0), 0), l: nights.reduce((s, n) => s + (n?.l ?? 0), 0), run: best }
  })
  rows.sort((a, b) => b.came - a.came || b.w - a.w || a.l - b.l || a.id.localeCompare(b.id))
  return { year: y, years, dates, games, there: dates.map((_, i) => rows.filter((r) => r.nights[i]).length), rows }
}
