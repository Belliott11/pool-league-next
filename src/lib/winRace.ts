import { allResults, oldGames } from "@/lib/hallOfFame"
import { readySummers } from "@/lib/lastSummer"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// The summer race (asked 2026-12-21): every player's wins added up night by night through a summer, as lines, so who pulled away and when
// reads at a glance. Also games over .500 (wins less losses), which does not reward showing up the way a wins total does. Every result
// counts whatever the filters, like records and standings (the old site's list, then this site's games).

export const MIN_GAMES = 5 // games that summer before a player gets a line

export interface RaceLine { id: string; wins: number[]; net: number[]; w: number; l: number }
export interface Race { year: string; years: string[]; dates: string[]; lines: RaceLine[] }

/** The summers with enough nights to chart: a new one waits, and last summer stays up, until its third night (`readySummers`). */
export function raceYears(state: PooleanState, old: RealGame[] = oldGames()): string[] {
  return readySummers(allResults(state, old).map((r) => ({ date: r.date, ids: [...r.won, ...r.lost] })), MIN_GAMES)
}

export function winRace(state: PooleanState, year?: string, old: RealGame[] = oldGames()): Race | null {
  const years = raceYears(state, old)
  const y = year && years.includes(year) ? year : years.at(-1)
  if (!y) return null
  const rows = allResults(state, old).filter((r) => r.date.startsWith(y))
  const dates = [...new Set(rows.map((r) => r.date))].sort()
  const at = new Map(dates.map((d, i) => [d, i]))
  const per = new Map<string, { w: number[]; l: number[] }>()
  const of = (id: string) => per.get(id) ?? per.set(id, { w: dates.map(() => 0), l: dates.map(() => 0) }).get(id)!
  for (const r of rows) {
    const i = at.get(r.date)!
    for (const id of r.won) of(id).w[i]++
    for (const id of r.lost) of(id).l[i]++
  }
  const lines: RaceLine[] = []
  for (const [id, { w, l }] of per) {
    const tw = w.reduce((a, b) => a + b, 0)
    const tl = l.reduce((a, b) => a + b, 0)
    if (tw + tl < MIN_GAMES) continue
    let sw = 0
    let sl = 0
    const wins: number[] = []
    const net: number[] = []
    for (let i = 0; i < dates.length; i++) {
      sw += w[i]
      sl += l[i]
      wins.push(sw)
      net.push(sw - sl)
    }
    lines.push({ id, wins, net, w: tw, l: tl })
  }
  lines.sort((a, b) => b.w - a.w || a.l - b.l || a.id.localeCompare(b.id))
  return { year: y, years, dates, lines }
}

// Who led after each night, by wins, with ties shared: how many nights each player spent in front.
export function nightsInFront(race: Race, by: "wins" | "net" = "wins"): Map<string, number> {
  const out = new Map<string, number>()
  for (let i = 0; i < race.dates.length; i++) {
    const top = Math.max(...race.lines.map((l) => l[by][i]))
    for (const l of race.lines) if (l[by][i] === top) out.set(l.id, (out.get(l.id) ?? 0) + 1)
  }
  return out
}
