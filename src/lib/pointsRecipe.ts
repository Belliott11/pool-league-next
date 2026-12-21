import { countsForBeatRate } from "@/lib/beatRate"
import { perNormalGame, qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Points recipe (asked 2026-12-21): where each player's points come from, as one bar a player: 2s they made on their own, 2s off a pass,
// 3s on their own, 3s off a pass, and free throws, a normal-length game's worth of each. Filmed games under the Filters, each player's own
// outlier games left out (`qualifyingGamesForPlayer`), like the other shooting cards.

export const KINDS = ["two", "twoAst", "three", "threeAst", "ft"] as const
export type Kind = (typeof KINDS)[number]
export const KIND_LABEL: Record<Kind, string> = { two: "2s on their own", twoAst: "2s off a pass", three: "3s on their own", threeAst: "3s off a pass", ft: "Free throws" }
export const MIN_GAMES = 3

export interface RecipeRow { id: string; games: number; points: number; per: Record<Kind, number>; perGame: number; share: Record<Kind, number> }
export interface Recipe { rows: RecipeRow[]; league: Record<Kind, number> }

const zero = (): Record<Kind, number> => ({ two: 0, twoAst: 0, three: 0, threeAst: 0, ft: 0 })
const cache = new WeakMap<PooleanState, Recipe>()

export function pointsRecipe(state: PooleanState): Recipe {
  const hit = cache.get(state)
  if (hit) return hit
  const rows: RecipeRow[] = []
  const league = zero()
  for (const p of state.players) {
    const games = qualifyingGamesForPlayer(state, p.id).filter((g) => countsForBeatRate(g) && g.scoringEvents.length > 0 && (g.teamA.includes(p.id) || g.teamB.includes(p.id)))
    if (games.length < MIN_GAMES) continue
    const pts = zero()
    for (const g of games)
      for (const e of g.scoringEvents) {
        if (e.scorerId !== p.id || e.made === false) continue
        const helped = !!e.assistId && e.assistId !== e.scorerId
        const k: Kind = e.points === 1 ? "ft" : e.points === 3 ? (helped ? "threeAst" : "three") : helped ? "twoAst" : "two"
        pts[k] += e.points
      }
    const points = KINDS.reduce((s, k) => s + pts[k], 0)
    if (points === 0) continue
    const per = zero()
    const share = zero()
    for (const k of KINDS) {
      per[k] = perNormalGame(pts[k], games)
      share[k] = pts[k] / points
      league[k] += pts[k]
    }
    rows.push({ id: p.id, games: games.length, points, per, perGame: perNormalGame(points, games), share })
  }
  const all = KINDS.reduce((s, k) => s + league[k], 0) || 1
  for (const k of KINDS) league[k] /= all
  rows.sort((a, b) => b.perGame - a.perGame || a.id.localeCompare(b.id))
  const out = { rows, league }
  cache.set(state, out)
  return out
}
