import { defenderShare } from "@/lib/beatRate"
import { defenseTable, MIN_RANK_SHOTS } from "@/lib/playerDefense"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Who takes on the most (asked 2026-12-30, in place of the classic Defensive Load table): how much of their team's guarding a player does
// against the points they save. Load is the classic panel's own number: their share of the shots with a tagged defender over an even share
// of them, shots off a beaten defender left out. Points saved is Who stops whom's, adjusted for the shooter.

export const MIN_EXPECTED = 8 // shots an even share would have been before a load is shown, as in the classic panel

export interface LoadRow { id: string; load: number; saved: number; shots: number; sure: boolean } // shots: guarded; sure: enough of them to rank

export function defenseLoad(state: PooleanState): LoadRow[] {
  const saved = new Map(defenseTable(state).defenders.map((d) => [d.id, d]))
  return state.players.flatMap((p) => {
    let mine = 0
    let even = 0
    for (const g of qualifyingGamesForPlayer(state, p.id)) {
      const team = g.teamA.includes(p.id) ? g.teamA : g.teamB
      const other = team === g.teamA ? g.teamB : g.teamA
      const shots = g.scoringEvents.filter((e) => other.includes(e.scorerId) && (e.points === 2 || e.points === 3) && !!e.defenderIds?.length && e.contestLevel !== "beat")
      even += shots.length / Math.max(1, team.length)
      for (const e of shots) if (e.defenderIds!.includes(p.id)) mine += defenderShare(e)
    }
    const d = saved.get(p.id)
    return even >= MIN_EXPECTED && d ? [{ id: p.id, load: mine / even, saved: d.adjusted10, shots: d.shots, sure: d.shots >= MIN_RANK_SHOTS }] : []
  }).sort((a, b) => b.load - a.load || a.id.localeCompare(b.id))
}
