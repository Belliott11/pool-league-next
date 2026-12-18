import { computeLeaderboard } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Scoring against efficiency, one dot per player (asked 2026-11-30, "points and TS"): across is points a game, up is true shooting
// (points over twice the shots, free throws counted at 0.44 of a shot), both from filmed games under the current filters, like the rest of
// the Stats page. The league lines cross at the median points a game and the league's true shooting over everyone shown, so the four
// corners read as: scores a lot and efficiently, efficient in a smaller role, scores a lot on more shots, scores less on more shots.

export const MIN_GAMES = 2 // filmed games before a player is placed
export const THIN_SHOTS = 25 // fewer shots (free throws included) than this is an early read: a ring on the chart, italics in the list

export interface VolumeRow {
  id: string
  name: string
  games: number
  points: number
  shots: number // 2s and 3s taken
  freeThrows: number
  perGame: number // points a game
  ts: number // true shooting, 0 to 1
  thin: boolean
}

export type Corner = "busy-good" | "picky-good" | "busy-less" | "quiet-less"

export interface ShotVolume {
  rows: VolumeRow[]
  medianPerGame: number
  leagueTs: number
  corner: (r: VolumeRow) => Corner
}

export const CORNER_TEXT: Record<Corner, string> = {
  "busy-good": "Scores a lot, efficiently",
  "picky-good": "Efficient in a smaller role",
  "busy-less": "Scores a lot on more shots",
  "quiet-less": "Scores less on more shots",
}

const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const tsOf = (points: number, fga: number, fta: number) => (fga + 0.44 * fta > 0 ? points / (2 * (fga + 0.44 * fta)) : 0)

export function shotVolume(state: PooleanState): ShotVolume {
  const rows: VolumeRow[] = computeLeaderboard(state)
    .filter((r) => r.gp >= MIN_GAMES && r.shooting.fga + r.shooting.fta > 0)
    .map((r) => {
      const { fga, fta } = r.shooting
      const points = r.totals.pts
      return {
        id: r.player.id,
        name: r.player.name,
        games: r.gp,
        points,
        shots: fga,
        freeThrows: fta,
        perGame: r.ptsPer25, // per normal-length game, like every "a game" number
        ts: tsOf(points, fga, fta),
        thin: fga + fta < THIN_SHOTS,
      }
    })
    .sort((a, b) => b.perGame - a.perGame)
  const medianPerGame = median(rows.map((r) => r.perGame))
  const leagueTs = tsOf(
    rows.reduce((n, r) => n + r.points, 0),
    rows.reduce((n, r) => n + r.shots, 0),
    rows.reduce((n, r) => n + r.freeThrows, 0),
  )
  const corner = (r: VolumeRow): Corner => {
    const busy = r.perGame >= medianPerGame
    const good = r.ts >= leagueTs
    return busy ? (good ? "busy-good" : "busy-less") : good ? "picky-good" : "quiet-less"
  }
  return { rows, medianPerGame, leagueTs, corner }
}
