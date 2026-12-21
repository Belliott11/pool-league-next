import { countsForBeatRate } from "@/lib/beatRate"
import type { PooleanState } from "@/lib/types"

// The passing web (asked 2026-12-21): every assisted make as a line from the passer to the scorer, thicker for more, over filmed games
// under the Filters. A picture of the classic Passing Chemistry grid's numbers.

export interface WebNode { id: string; assists: number; received: number }
export interface WebEdge { from: string; to: string; n: number }
export interface PassWeb { nodes: WebNode[]; edges: WebEdge[]; assisted: number; made: number }

const cache = new WeakMap<PooleanState, PassWeb>()

export function passWeb(state: PooleanState): PassWeb {
  const hit = cache.get(state)
  if (hit) return hit
  const edges = new Map<string, WebEdge>()
  const nodes = new Map<string, WebNode>()
  const node = (id: string) => nodes.get(id) ?? nodes.set(id, { id, assists: 0, received: 0 }).get(id)!
  let made = 0
  let assisted = 0
  for (const g of state.games) {
    if (!countsForBeatRate(g) || g.scoringEvents.length === 0) continue
    const side = (id: string) => (g.teamA.includes(id) ? 0 : g.teamB.includes(id) ? 1 : null)
    for (const e of g.scoringEvents) {
      if (e.made === false || (e.points !== 2 && e.points !== 3) || side(e.scorerId) === null) continue
      made++
      node(e.scorerId)
      const p = e.assistId
      if (!p || p === e.scorerId || side(p) !== side(e.scorerId)) continue
      assisted++
      node(p).assists++
      node(e.scorerId).received++
      const k = `${p}>${e.scorerId}`
      const ed = edges.get(k) ?? edges.set(k, { from: p, to: e.scorerId, n: 0 }).get(k)!
      ed.n++
    }
  }
  const out: PassWeb = {
    nodes: [...nodes.values()].filter((n) => n.assists + n.received > 0).sort((a, b) => b.assists + b.received - (a.assists + a.received) || a.id.localeCompare(b.id)),
    edges: [...edges.values()].sort((a, b) => b.n - a.n || a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
    assisted,
    made,
  }
  cache.set(state, out)
  return out
}
