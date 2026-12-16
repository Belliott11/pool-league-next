import { realSeasonsInOrder } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Best trios (asked 2026-12-16): most games are 3 on 3, and "Who makes you better" only looks at pairs. Every three players on one team
// in a result count as a trio (a team of four holds four of them), over every result on record: the old site's list, then this site's
// games after it ends, whatever the filters, like records. A trio's win share leans toward even by LEAN games, and is held against what
// the three's own records say (the average of each one's win share over every result), so a trio of strong players is not news.

export const LEAN = 4
export const MIN_GAMES = 3

export interface Result { a: string[]; b: string[]; w: "A" | "B" }
export interface Trio { ids: [string, string, string]; record: [number, number]; share: number; alone: number; lift: number }

export function leagueResults(state: PooleanState): Result[] {
  const old = realSeasonsInOrder().flatMap((s) => s.games)
  const cutoff = old.reduce((d, r) => (r.date > d ? r.date : d), "")
  const out: Result[] = old.filter((g) => g.w === "A" || g.w === "B").map((g) => ({ a: g.a, b: g.b, w: g.w as "A" | "B" }))
  for (const g of state.games)
    if (!g.test && !g.liveInProgress && g.date > cutoff && (g.winner === "A" || g.winner === "B")) out.push({ a: g.teamA, b: g.teamB, w: g.winner })
  return out
}

export function trioBoard(results: Result[], min = MIN_GAMES): Trio[] {
  const solo = new Map<string, [number, number]>()
  const trios = new Map<string, [number, number]>()
  for (const r of results)
    for (const [team, won] of [[r.a, r.w === "A"], [r.b, r.w === "B"]] as const) {
      for (const id of team) { const s = solo.get(id) ?? [0, 0]; s[won ? 0 : 1]++; solo.set(id, s) }
      const ids = [...new Set(team)].sort()
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++)
          for (let k = j + 1; k < ids.length; k++) {
            const key = `${ids[i]},${ids[j]},${ids[k]}`
            const s = trios.get(key) ?? [0, 0]; s[won ? 0 : 1]++; trios.set(key, s)
          }
    }
  const shareOf = (id: string) => { const [w, l] = solo.get(id) ?? [0, 0]; return w + l ? w / (w + l) : 0.5 }
  const out: Trio[] = []
  for (const [key, record] of trios) {
    const games = record[0] + record[1]
    if (games < min) continue
    const ids = key.split(",") as [string, string, string]
    const share = (record[0] + LEAN / 2) / (games + LEAN)
    const alone = ids.reduce((n, id) => n + shareOf(id), 0) / 3
    out.push({ ids, record, share, alone, lift: share - alone })
  }
  return out.sort((x, y) => y.share - x.share || y.record[0] - x.record[0])
}
