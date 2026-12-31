import { nightOrder } from "@/lib/fatigue"
import { oldGames } from "@/lib/hallOfFame"
import { scoreOf } from "@/lib/nightRecap"
import type { RealGame } from "@/lib/real"
import { gameKey } from "@/lib/winImpact"
import type { Game, PooleanState } from "@/lib/types"

// How the teams moved through a night (asked 2026-12-31): every game of the night in order as two stacks of players, a line a player from
// one game to the next. Which team is on top means nothing in itself, so each game is turned the way that moves the fewest people. Every
// result on record for the night, filmed or not, whatever the Filters.

export const MIN_GAMES = 3

export interface NightColumn { top: string[]; bottom: string[]; won: "top" | "bottom"; gameId: string | null; score: [number, number] | null } // score: top then bottom
export interface NightLine { id: string; at: (number | null)[]; w: number; l: number; mates: number } // at: the row in each game, null when sat out
export interface NightTeams { games: NightColumn[]; rows: number; split: number; lines: NightLine[]; lineups: number } // split: rows above the middle

const key = (ids: string[]) => [...ids].sort().join(",")

export function nightTeams(state: PooleanState, date: string, old: RealGame[] = oldGames()): NightTeams | null {
  const mine = nightOrder(state, date).filter((g) => g.teamA.length && g.teamB.length)
  const winner = (g: Game) => { const [a, b] = scoreOf(g); return a === b ? null : a > b ? "A" : "B" }
  const left = [...mine]
  const take = (r: RealGame): Game | null => {
    const same = left.filter((g) => gameKey(date, g.teamA, g.teamB) === gameKey(date, r.a, r.b))
    const g = same.find((s) => { const w = winner(s); return w && key(w === "A" ? s.teamA : s.teamB) === key(r.w === "A" ? r.a : r.b) }) ?? same[0]
    if (g) left.splice(left.indexOf(g), 1)
    return g ?? null
  }
  const flat: { a: string[]; b: string[]; aWon: boolean; g: Game | null }[] = old.filter((r) => r.date === date).sort((x, y) => x.n - y.n).map((r) => ({ a: r.a, b: r.b, aWon: r.w === "A", g: take(r) }))
  const listed = new Set(old.filter((r) => r.date === date).map((r) => gameKey(date, r.a, r.b)))
  for (const g of left) {
    const w = winner(g)
    if (w && !listed.has(gameKey(date, g.teamA, g.teamB))) flat.push({ a: g.teamA, b: g.teamB, aWon: w === "A", g })
  }
  if (flat.length < MIN_GAMES) return null

  const side = new Map<string, number>() // where each player last was: 1 on top, -1 below
  const games: NightColumn[] = flat.map(({ a, b, aWon, g }) => {
    const pull = a.reduce((s, id) => s + (side.get(id) ?? 0), 0) - b.reduce((s, id) => s + (side.get(id) ?? 0), 0)
    const up = pull >= 0
    const [top, bottom] = up ? [a, b] : [b, a]
    top.forEach((id) => side.set(id, 1))
    bottom.forEach((id) => side.set(id, -1))
    let score: [number, number] | null = null
    if (g && !g.stoppedEarly) {
      const [x, y] = scoreOf(g)
      const aFirst = key(g.teamA) === key(a)
      const [sa, sb] = aFirst ? [x, y] : [y, x]
      if (sa !== sb && sa > sb === aWon) score = up ? [sa, sb] : [sb, sa]
    }
    return { top: [...top], bottom: [...bottom], won: aWon === up ? "top" : "bottom", gameId: g?.id ?? null, score }
  })

  // Both stacks grow away from the middle. Each is put in the order its players come from and go to, a few passes each way, for fewer crossings.
  const split = Math.max(...games.map((c) => c.top.length))
  const rows = split + Math.max(...games.map((c) => c.bottom.length))
  const row = (c: NightColumn, id: string) => { const t = c.top.indexOf(id); return t >= 0 ? split - c.top.length + t : c.bottom.includes(id) ? split + c.bottom.indexOf(id) : null }
  const near = (i: number, id: string, step: number) => { for (let k = i + step; k >= 0 && k < games.length; k += step) { const r = row(games[k], id); if (r !== null) return r } return null }
  const settle = (i: number, step: number) => {
    for (const team of [games[i].top, games[i].bottom]) {
      const want = new Map(team.map((id) => [id, near(i, id, step) ?? row(games[i], id)!]))
      team.sort((x, y) => want.get(x)! - want.get(y)! || x.localeCompare(y))
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = games.length - 2; i >= 0; i--) settle(i, 1)
    for (let i = 1; i < games.length; i++) settle(i, -1)
  }

  const lines = [...new Set(games.flatMap((c) => [...c.top, ...c.bottom]))].map((id): NightLine => {
    const mates = new Set<string>()
    let w = 0, l = 0
    const at = games.map((c) => {
      const r = row(c, id)
      if (r === null) return null
      const up = c.top.includes(id)
      for (const m of up ? c.top : c.bottom) if (m !== id) mates.add(m)
      if ((c.won === "top") === up) w++
      else l++
      return r
    })
    return { id, at, w, l, mates: mates.size }
  }).sort((a, b) => b.w - a.w || a.l - b.l || a.id.localeCompare(b.id))
  const lineups = new Set(games.map((c) => [key(c.top), key(c.bottom)].sort().join("|"))).size
  return { games, rows, split, lines, lineups }
}

/** One player's night in words, no pronoun in it. */
export const nightLineWords = (l: NightLine, games: number) =>
  `${l.w}-${l.l}${l.w + l.l < games ? `, playing ${l.w + l.l} of the ${games} games` : ""}, with ${l.mates} different teammate${l.mates === 1 ? "" : "s"}.`
