import { countsForBeatRate } from "@/lib/beatRate"
import type { PooleanState } from "@/lib/types"

// Who carried (2026-12-23): each player's share of their own team's points, game by game, against an even split (a half in 2 on 2, a third
// in 3 on 3). Filmed games under the Filters' team sizes; a game stopped early is left out.

export const MIN_POINTS = 6 // team points before its shares mean anything
export const MIN_GAMES = 3 // games before a player is listed

export interface ShareSide { team: "A" | "B"; points: number; won: boolean; parts: { id: string; points: number; share: number }[] } // most points first
export interface ShareGame { id: string; date: string; sides: [ShareSide, ShareSide] }
export interface ShareRow {
  id: string
  games: number
  share: number // their points over their teams' points
  even: number // what an even split would have been over the same points
  over: number // share less even
  high: { game: string; date: string; share: number }
  led: number // games they scored the most on their team, ties shared
}
export interface PointShare { games: ShareGame[]; rows: ShareRow[] }

export function pointShare(state: PooleanState): PointShare {
  const games: ShareGame[] = []
  for (const g of state.games) {
    if (!countsForBeatRate(g) || g.test) continue
    const got = new Map<string, number>()
    for (const e of g.scoringEvents) if (e.made !== false) got.set(e.scorerId, (got.get(e.scorerId) ?? 0) + e.points)
    const side = (team: "A" | "B", ids: string[]): ShareSide => {
      const points = ids.reduce((s, id) => s + (got.get(id) ?? 0), 0)
      return { team, points, won: false, parts: ids.map((id) => ({ id, points: got.get(id) ?? 0, share: points ? (got.get(id) ?? 0) / points : 0 })).sort((a, b) => b.points - a.points || a.id.localeCompare(b.id)) }
    }
    const a = side("A", g.teamA)
    const b = side("B", g.teamB)
    if (Math.min(a.points, b.points) < MIN_POINTS) continue
    a.won = a.points > b.points
    b.won = b.points > a.points
    games.push({ id: g.id, date: g.date || "", sides: [a, b] })
  }
  games.sort((x, y) => y.date.localeCompare(x.date))
  const per = new Map<string, { games: number; pts: number; team: number; even: number; led: number; high: ShareRow["high"] }>()
  for (const g of games)
    for (const s of g.sides)
      for (const p of s.parts) {
        const r = per.get(p.id) ?? per.set(p.id, { games: 0, pts: 0, team: 0, even: 0, led: 0, high: { game: g.id, date: g.date, share: -1 } }).get(p.id)!
        r.games++
        r.pts += p.points
        r.team += s.points
        r.even += s.points / s.parts.length
        if (p.points === s.parts[0].points) r.led++
        if (p.share > r.high.share) r.high = { game: g.id, date: g.date, share: p.share }
      }
  const rows = [...per]
    .filter(([, r]) => r.games >= MIN_GAMES)
    .map(([id, r]): ShareRow => ({ id, games: r.games, share: r.pts / r.team, even: r.even / r.team, over: (r.pts - r.even) / r.team, high: r.high, led: r.led }))
    .sort((x, y) => y.over - x.over || x.id.localeCompare(y.id))
  return { games, rows }
}
