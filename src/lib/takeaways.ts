import { countsForBeatRate } from "@/lib/beatRate"
import type { PooleanState } from "@/lib/types"

// Who took it from whom (2026-12-23): every live-ball turnover with someone credited for forcing it, and every blocked shot, as a flow from
// the player who lost the ball to the one who took it. Counts over filmed games under the Filters. A miss out of bounds is a miss, not a
// turnover, and a shot that was both blocked and logged as a turnover counts once.

export const MIN_TAKES = 10 // takeaways in the league before the picture is drawn

export interface TakeFlow { from: string; to: string; n: number; blocks: number } // from lost it, to took it
export interface Takeaways {
  flows: TakeFlow[] // most first
  takers: { id: string; n: number }[]
  losers: { id: string; n: number }[]
  total: number
  blocks: number
  unforced: number // live-ball turnovers nobody was credited with forcing
}

export function takeaways(state: PooleanState): Takeaways {
  const flows = new Map<string, TakeFlow>()
  let unforced = 0
  for (const g of state.games) {
    if (!countsForBeatRate(g)) continue
    const side = (id: string) => (g.teamA.includes(id) ? 0 : g.teamB.includes(id) ? 1 : null)
    const add = (from: string, to: string | null | undefined, block: boolean) => {
      if (side(from) === null) return false
      if (!to || side(to) === null || side(to) === side(from)) return false
      const k = `${from}>${to}`
      const f = flows.get(k) ?? flows.set(k, { from, to, n: 0, blocks: 0 }).get(k)!
      f.n++
      if (block) f.blocks++
      return true
    }
    for (const t of g.turnoverEvents) if (!t.missEventId && !add(t.playerId, t.opponentId, false) && side(t.playerId) !== null) unforced++
    for (const e of g.scoringEvents) if (e.blockerId && !e.turnoverEventId) add(e.scorerId, e.blockerId, true)
  }
  const list = [...flows.values()].sort((a, b) => b.n - a.n || a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
  const sum = (key: "from" | "to") => {
    const m = new Map<string, number>()
    for (const f of list) m.set(f[key], (m.get(f[key]) ?? 0) + f.n)
    return [...m].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
  }
  return { flows: list, takers: sum("to"), losers: sum("from"), total: list.reduce((s, f) => s + f.n, 0), blocks: list.reduce((s, f) => s + f.blocks, 0), unforced }
}
