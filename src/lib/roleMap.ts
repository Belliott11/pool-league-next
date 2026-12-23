import { countsForBeatRate } from "@/lib/beatRate"
import { perNormalGame, qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Scorer or creator (asked 2026-12-21): shots a normal-length game across, assists up, points for the size of the dot. The league's middle
// each way splits it into four roles. Filmed games under the Filters, each player's own outlier games left out.

export const MIN_GAMES = 3
export const ROLES = ["both", "scorer", "creator", "support"] as const
export type Role = (typeof ROLES)[number]
export const ROLE_LABEL: Record<Role, string> = { both: "Does both", scorer: "Scorer", creator: "Creator", support: "Off the ball" }

export interface RoleRow { id: string; games: number; shots: number; assists: number; points: number; role: Role }
export interface RoleMap { rows: RoleRow[]; midShots: number; midAssists: number }

const middle = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0
}

export function roleMap(state: PooleanState): RoleMap {
  const rows = state.players.flatMap((p) => {
    const games = qualifyingGamesForPlayer(state, p.id).filter((g) => countsForBeatRate(g) && (g.teamA.includes(p.id) || g.teamB.includes(p.id)))
    if (games.length < MIN_GAMES) return []
    let shots = 0
    let assists = 0
    let points = 0
    for (const g of games)
      for (const e of g.scoringEvents) {
        if (e.scorerId === p.id) {
          if (e.points !== 1) shots++
          if (e.made !== false) points += e.points
        } else if (e.assistId === p.id && e.made !== false) assists++
      }
    return [{ id: p.id, games: games.length, shots: perNormalGame(shots, games), assists: perNormalGame(assists, games), points: perNormalGame(points, games) }]
  })
  const midShots = middle(rows.map((r) => r.shots))
  const midAssists = middle(rows.map((r) => r.assists))
  const role = (r: { shots: number; assists: number }): Role =>
    r.shots >= midShots ? (r.assists >= midAssists ? "both" : "scorer") : r.assists >= midAssists ? "creator" : "support"
  return { rows: rows.map((r) => ({ ...r, role: role(r) })).sort((a, b) => b.points - a.points || a.id.localeCompare(b.id)), midShots, midAssists }
}
