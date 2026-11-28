import { matchups } from "@/lib/evenTeams"
import { getRealMatchupModel, PREGAME_SHRINK } from "@/lib/matchup"
import type { PooleanState } from "@/lib/types"

// Strength of schedule (Stats page, Matchups tab): over every result, how strong each player's teammates and opponents were, by the
// model's rating (power ranking with newcomers' results mixed in, blendPct in matchup.ts), and the record an average player would have had in exactly their games. That average player is them swapped for a ranking of
// AVERAGE_PCT, with the pre-game read's own weights for power rankings and team size (matchup.ts; the history-together term is left out,
// since it would count each game's own result). Rankings are everyone's current ones (last summer's season card), so this is a look back,
// not what was known on the night. Every result counts whatever the filters, like records.

export const AVERAGE_PCT = 50
export const MIN_RESULTS = 8

export interface ScheduleRow {
  id: string
  games: number
  won: number
  lost: number
  avgWins: number // what an average player would have won in the same games
  mates: number | null // teammates' average power ranking (null when they always played alone)
  opps: number // opponents' average power ranking
}

const sig = (z: number) => 1 / (1 + Math.exp(-z))
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length

export function schedule(state: PooleanState): ScheduleRow[] {
  const model = getRealMatchupModel()
  if (!model) return []
  const pct = model.lookups.pctOf
  const [w0, w1] = model.w
  const by = new Map<string, { games: number; won: number; avgWins: number; mates: number[]; opps: number[] }>()
  for (const m of matchups(state)) {
    for (const side of ["A", "B"] as const) {
      const team = side === "A" ? m.a : m.b
      const other = side === "A" ? m.b : m.a
      const size = (team.length + other.length) / 2
      const oppSum = other.reduce((a, id) => a + pct(id), 0)
      for (const id of team) {
        const mates = team.filter((x) => x !== id)
        const mateSum = mates.reduce((a, x) => a + pct(x), 0)
        const p = sig(PREGAME_SHRINK * (w0 * ((AVERAGE_PCT + mateSum - oppSum) / size / 10) + w1 * (team.length - other.length)))
        const r = by.get(id) ?? by.set(id, { games: 0, won: 0, avgWins: 0, mates: [], opps: [] }).get(id)!
        r.games++
        if (m.winner === side) r.won++
        r.avgWins += p
        for (const x of mates) r.mates.push(pct(x))
        for (const x of other) r.opps.push(pct(x))
      }
    }
  }
  return [...by]
    .filter(([, r]) => r.games >= MIN_RESULTS)
    .map(([id, r]) => ({ id, games: r.games, won: r.won, lost: r.games - r.won, avgWins: r.avgWins, mates: r.mates.length ? mean(r.mates) : null, opps: mean(r.opps) }))
    .sort((a, b) => a.avgWins / a.games - b.avgWins / b.games) // toughest schedule first
}
