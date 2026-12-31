// Last summer behind this one (asked 2026-12-31): a line added up night by night this summer against the same player's line the summer
// before, at the same number of nights in, not on the same date, since a summer can start in June or July. Used by the summer race, Wins
// against the odds and Tug of war. Nothing shows until two summers have enough games.

export const MIN_NIGHTS = 3 // nights before a summer has a line worth drawing
const MIN_LINES = 3 // players with enough games that summer

/** The summers with enough nights and players for a chart, oldest first. With none, every summer, so a brand new league still has its first. */
export function readySummers(rows: { date: string; ids: string[] }[], minGames: number): string[] {
  const per = new Map<string, { nights: Set<string>; games: Map<string, number> }>()
  for (const r of rows) {
    const y = r.date.slice(0, 4)
    const s = per.get(y) ?? per.set(y, { nights: new Set(), games: new Map() }).get(y)!
    s.nights.add(r.date)
    for (const id of r.ids) s.games.set(id, (s.games.get(id) ?? 0) + 1)
  }
  const all = [...per.keys()].sort()
  const ready = all.filter((y) => { const s = per.get(y)!; return s.nights.size >= MIN_NIGHTS && [...s.games.values()].filter((n) => n >= minGames).length >= MIN_LINES })
  return ready.length ? ready : all
}

export const summerBefore = (years: string[], year: string): string | null => years[years.indexOf(year) - 1] ?? null

export interface Pace { n: number; now: number; then: number; gap: number; all: number | null } // all: last summer's nights when it had fewer than this one so far

export function pace(now: number[], then: number[] | undefined): Pace | null {
  if (!now.length || !then?.length) return null
  const n = now.length
  const a = now[n - 1], b = then[Math.min(n, then.length) - 1]
  return { n, now: a, then: b, gap: a - b, all: n > then.length ? then.length : null }
}

const at = (p: Pace, year: string, what: string) => (p.all ? `in all ${p.all} ${what} of summer ${year}` : `at the same point in summer ${year}`)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

/** "Ben: 11 wins after 4 nights, 3 more than at the same point in summer 2026." */
export function winsPace(name: string, p: Pace, by: "wins" | "net", year: string): string {
  const size = Math.abs(p.gap)
  const now = by === "wins" ? plural(p.now, "win") : p.now === 0 ? "even" : `${Math.abs(p.now)} ${p.now > 0 ? "over" : "under"} .500`
  const against = size === 0 ? `the same as ${at(p, year, "nights")}` : `${size} ${by === "wins" ? (p.gap > 0 ? "more" : "fewer") : p.gap > 0 ? "better" : "worse"} than ${at(p, year, "nights")}`
  return `${name}: ${now} after ${plural(p.n, "night")}, ${against}.`
}

/** The same for wins against the odds, which are not whole numbers. */
export function oddsPace(name: string, p: Pace, year: string): string {
  const gap = Number(p.gap.toFixed(1))
  const now = Number(p.now.toFixed(1))
  const start = now === 0 ? "level with the odds" : `${Math.abs(now).toFixed(1)} wins ${now > 0 ? "above" : "below"} the odds`
  return `${name}: ${start} after ${plural(p.n, "night")}, ${gap === 0 ? `the same as ${at(p, year, "nights")}` : `${Math.abs(gap).toFixed(1)} ${gap > 0 ? "better" : "worse"} than ${at(p, year, "nights")}`}.`
}

/** Two players' games against each other this summer, beside the same number of games last summer. `now` and `then` are the lead after each game. */
export function tugPace(a: string, b: string, now: number[], then: number[], year: string): string {
  const p = pace(now, then)
  if (!p) return ""
  const m = p.all ?? p.n
  const say = (lead: number, n: number) => (lead === 0 ? `level at ${n / 2}-${n / 2}` : `${lead > 0 ? a : b} leading ${(n + Math.abs(lead)) / 2}-${(n - Math.abs(lead)) / 2}`)
  return `After ${plural(p.n, "game")} this summer: ${say(p.now, p.n)}. ${p.all ? `All ${p.all} games` : "At the same point"} in summer ${year}: ${say(p.then, m)}.`
}
