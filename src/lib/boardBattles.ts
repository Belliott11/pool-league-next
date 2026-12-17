import type { PooleanState } from "@/lib/types"

// Battle of the boards: who wins the rebound when two players go for it, from the tagged rebound contests (the rebounder against
// each player listed as contesting it). Every finished, non-test game counts, whatever the filters, like records. The classic
// Rebound Battle Record and Head-to-Head panels (legacy-core.ts) read the same tags over the filtered games; this is the pair
// count the live "Who should guard whom" card shows beside each assignment.
export type BoardWins = Map<string, number> // "winner|loser" -> rebounds won

export function boardBattles(state: PooleanState): BoardWins {
  const wins: BoardWins = new Map()
  for (const g of state.games) {
    if (g.test || g.liveInProgress) continue
    for (const e of g.scoringEvents ?? []) {
      if (e.made !== false || !e.rebounderId || e.turnoverEventId) continue
      for (const c of e.reboundContesterIds ?? []) {
        if (c === e.rebounderId) continue
        const k = `${e.rebounderId}|${c}`
        wins.set(k, (wins.get(k) ?? 0) + 1)
      }
    }
  }
  return wins
}

export function boardRecord(wins: BoardWins, a: string, b: string): { wins: number; losses: number } {
  return { wins: wins.get(`${a}|${b}`) ?? 0, losses: wins.get(`${b}|${a}`) ?? 0 }
}
