import { boardSeasons, rankBoard, STATS, type StatKey } from "@/lib/rankBoard"
import type { PooleanState } from "@/lib/types"

// Where everyone ranks (asked 2026-12-30): a line a player across eight of the Leaderboard's stats, first place at the top, so an all-round
// player runs flat and a specialist zigzags. The same numbers and minimums as the Leaderboard, over one summer; players who meet the minimum
// in MIN_STATS of them, ranked among themselves, equal numbers sharing a place. A stat they fall short in is a gap (null).

export const LADDER: { key: StatKey; name: string }[] = [
  { key: "winPct", name: "Win %" }, { key: "ppg", name: "Points" }, { key: "ts", name: "True sh." }, { key: "apg", name: "Assists" },
  { key: "tovpg", name: "Ball care" }, { key: "rpg", name: "Boards" }, { key: "stocks", name: "Stl+blk" }, { key: "twoWay", name: "Two-Way" },
]
export const MIN_PLAYERS = 4
export const MIN_STATS = 6

export interface LadderRow { id: string; places: (number | null)[]; values: (number | null)[]; avg: number; spread: number } // spread: worst place less best
export interface Ladder { season: string; rows: LadderRow[] }

export function rankLadder(state: PooleanState, season?: string): Ladder | null {
  const year = season ?? boardSeasons(state)[0]
  if (!year) return null
  const boards = LADDER.map(({ key }) => new Map(rankBoard(state, key, year).filter((r) => r.qualified && Number.isFinite(r.value)).map((r) => [r.id, r.value])))
  const ids = [...new Set(boards.flatMap((b) => [...b.keys()]))].filter((id) => boards.filter((b) => b.has(id)).length >= MIN_STATS)
  if (ids.length < MIN_PLAYERS) return null
  const rows = ids.map((id): LadderRow => {
    const values = boards.map((b) => b.get(id) ?? null)
    const places = values.map((v, i) => {
      if (v === null) return null
      const low = STATS.find((s) => s.key === LADDER[i].key)!.low
      return 1 + ids.filter((x) => boards[i].has(x) && (low ? boards[i].get(x)! < v : boards[i].get(x)! > v)).length
    })
    const got = places.filter((x): x is number => x !== null)
    return { id, places, values, avg: got.reduce((a, b) => a + b, 0) / got.length, spread: Math.max(...got) - Math.min(...got) }
  })
  return { season: year, rows: rows.sort((a, b) => a.avg - b.avg || a.id.localeCompare(b.id)) }
}
