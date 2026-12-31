import { realSeasonsInOrder } from "@/lib/real"

// Power rankings night by night (asked 2026-12-31): each ranked player's place on every night the room voted, as a line, and who was first
// each night. Last summer was the last season to vote, so this is a look back at the room's own votes, never a standing. Poolean passes
// its own boards; here they are the old site's.

export const MIN_NIGHTS = 3 // ranked nights before a player gets a line

export interface RankNight { date: string; order: string[] } // first to last
export interface RankLine { id: string; places: (number | null)[]; nights: number; firsts: number; best: number } // null: not ranked that night
export interface RankRace { dates: string[]; first: string[]; deepest: number; lines: RankLine[] }

export const oldRankNights = (): RankNight[] =>
  (realSeasonsInOrder().filter((s) => s.rankings.length).at(-1)?.rankings ?? [])
    .map((r) => ({ date: r.date, order: [...r.players].sort((a, b) => a.rank - b.rank).map((p) => p.slug) }))
    .sort((a, b) => a.date.localeCompare(b.date))

export function rankRace(nights: RankNight[] = oldRankNights()): RankRace | null {
  const ranked = nights.filter((n) => n.order.length)
  if (ranked.length < 3) return null
  const lines = [...new Set(ranked.flatMap((n) => n.order))]
    .map((id): RankLine => {
      const places = ranked.map((n) => n.order.indexOf(id) + 1 || null)
      const had = places.filter((p): p is number => p !== null)
      return { id, places, nights: had.length, firsts: had.filter((p) => p === 1).length, best: Math.min(...had) }
    })
    .filter((l) => l.nights >= MIN_NIGHTS)
    .sort((a, b) => b.firsts - a.firsts || a.best - b.best || b.nights - a.nights || a.id.localeCompare(b.id))
  if (!lines.length) return null
  return { dates: ranked.map((n) => n.date), first: ranked.map((n) => n.order[0]), deepest: Math.max(...ranked.map((n) => n.order.length)), lines }
}

/** The stretches of a line with a place on every night, and the gaps between them (nights missed). */
export function rankPaths(places: (number | null)[]): { on: [number, number][][]; gaps: [[number, number], [number, number]][] } {
  const on: [number, number][][] = []
  const gaps: [[number, number], [number, number]][] = []
  let last: [number, number] | null = null
  places.forEach((p, i) => {
    if (p === null) return
    if (last && last[0] === i - 1) on.at(-1)!.push([i, p])
    else {
      if (last) gaps.push([last, [i, p]])
      on.push([[i, p]])
    }
    last = [i, p]
  })
  return { on, gaps }
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`)
/** One player's line in words, written with they (`forPlayer` turns it). */
export function rankWords(l: RankLine, nights: number): string {
  const nth = (n: number) => `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"}`
  return `Ranked on ${l.nights} of ${nights} nights, ${l.firsts ? `first ${times(l.firsts)}` : `${nth(l.best)} at their best`}.`
}
