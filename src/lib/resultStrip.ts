import { allResults, oldGames } from "@/lib/hallOfFame"
import type { RealGame } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Every result (asked 2026-12-30): each player's games in order, a mark up for a win and down for a loss, so runs show as blocks. Every
// result counts whatever the filters, like records (the old site's list, then this site's games).

export const MIN_GAMES = 8

export interface Run { from: number; n: number; start: string; end: string }
export interface StripRow { id: string; games: { date: string; won: boolean }[]; w: number; l: number; best: Run | null; worst: Run | null; now: number } // now: +3 is three wins in a row, -2 two losses

export function resultStrip(state: PooleanState, old: RealGame[] = oldGames()): StripRow[] {
  const per = new Map<string, StripRow["games"]>()
  for (const r of allResults(state, old))
    for (const [ids, won] of [[r.won, true], [r.lost, false]] as const)
      for (const id of ids) (per.get(id) ?? per.set(id, []).get(id)!).push({ date: r.date, won })
  const rows: StripRow[] = []
  for (const [id, games] of per) {
    if (games.length < MIN_GAMES) continue
    let best: Run | null = null
    let worst: Run | null = null
    let from = 0
    let now = 0
    games.forEach((g, i) => {
      if (i && g.won !== games[i - 1].won) from = i
      const run: Run = { from, n: i - from + 1, start: games[from].date, end: g.date }
      if (g.won && run.n > (best?.n ?? 0)) best = run
      if (!g.won && run.n > (worst?.n ?? 0)) worst = run
      now = g.won ? run.n : -run.n
    })
    const w = games.filter((g) => g.won).length
    rows.push({ id, games, w, l: games.length - w, best, worst, now })
  }
  return rows.sort((a, b) => b.games.length - a.games.length || b.w - a.w || a.id.localeCompare(b.id))
}
