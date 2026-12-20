import { sizeAllowed } from "@/lib/filters"
import { gameSides } from "@/lib/possessions"
import type { Game, PooleanState } from "@/lib/types"

// Lineup lab (asked 2026-12-20): points scored and allowed per trip for every two or three players on the same team, from the filmed
// trips. The Lineups records (lineups.ts) and Best trios count wins, a handful a night; a team has about a dozen trips a game, so a
// group's scoring and stopping show up sooner. Nobody subs in pool basketball, so a group is on the floor for every trip of every game
// it shared. Each side's rate leans on the league's points a trip by LEAN trips; net is scored less allowed, per PER trips. Filmed,
// finished games whose team sizes the Filters allow, the same games as the per-trip panels (possessions.ts).

export const LEAN = 30
export const PER = 10
export const MIN_GAMES = 2
export const THIN = 60 // trips a side under which a row is in italics

export interface LabRow {
  ids: string[]
  games: number
  wins: number
  trips: number
  pts: number
  oppTrips: number
  oppPts: number
  off: number // leaned points a trip, times PER
  def: number // leaned points allowed a trip, times PER
  net: number // off - def
}

const counts = (g: Game) => g.scoringEvents.length > 0 && !g.liveInProgress && !g.stoppedEarly && !g.test && sizeAllowed(g)

const combos = (ids: string[], k: number): string[][] => (k === 0 ? [[]] : ids.flatMap((id, i) => combos(ids.slice(i + 1), k - 1).map((rest) => [id, ...rest])))

export function lineupLab(state: PooleanState, size: 2 | 3, min = MIN_GAMES): { rows: LabRow[]; league: number } {
  const acc = new Map<string, Omit<LabRow, "off" | "def" | "net">>()
  let lt = 0, lp = 0
  for (const g of state.games) {
    if (!counts(g)) continue
    const { a, b } = gameSides(g)
    lt += a.trips + b.trips
    lp += a.pts + b.pts
    for (const [team, mine, theirs, won] of [[g.teamA, a, b, g.winner === "A"], [g.teamB, b, a, g.winner === "B"]] as const)
      for (const ids of combos([...new Set(team)].sort(), size)) {
        const key = ids.join("|")
        const r = acc.get(key) ?? acc.set(key, { ids, games: 0, wins: 0, trips: 0, pts: 0, oppTrips: 0, oppPts: 0 }).get(key)!
        r.games++
        if (won) r.wins++
        r.trips += mine.trips
        r.pts += mine.pts
        r.oppTrips += theirs.trips
        r.oppPts += theirs.pts
      }
  }
  const league = lt > 0 ? lp / lt : 0
  const lean = (pts: number, trips: number) => ((pts + league * LEAN) / (trips + LEAN)) * PER
  const rows = [...acc.values()]
    .filter((r) => r.games >= min && r.trips > 0 && r.oppTrips > 0)
    .map((r) => { const off = lean(r.pts, r.trips), def = lean(r.oppPts, r.oppTrips); return { ...r, off, def, net: off - def } })
    .sort((x, y) => y.net - x.net || y.trips - x.trips)
  return { rows, league: league * PER }
}
