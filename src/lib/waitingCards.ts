import { filmedGames } from "@/lib/filmed"
import { sizeAllowed } from "@/lib/filters"
import { gameNumbers } from "@/lib/fatigue"
import { lineupLab } from "@/lib/lineupLab"
import { ruleImpact } from "@/lib/ruleImpact"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import type { PooleanState } from "@/lib/types"

// Cards that wait for more film (asked 2026-12-31): what each one said rested on one or two games. Each comes back by itself, on the page, in
// Jump and in search, once `cardReady` says so. The classic panels that wait are in enoughFilm.ts.

export type WaitingCard = "lineups" | "tire" | "hotCold" | "rules"

export const LINEUP_GAMES = 4 // filmed games together before a pair counts, and how many pairs it takes
export const LINEUP_PAIRS = 6
export const TIRE_NIGHTS = 4 // nights with a filmed first, second and third game
export const HOT_SHOTS = 30 // three stretches of ten, and how many players it takes
export const HOT_PLAYERS = 6

const READY: Record<WaitingCard, (state: PooleanState) => boolean> = {
  lineups: (s) => lineupLab(s, 2, LINEUP_GAMES).rows.length >= LINEUP_PAIRS,
  tire: (s) => {
    const number = gameNumbers(s)
    const games = filmedGames(s).filter(sizeAllowed)
    return [1, 2, 3].every((n) => games.filter((g) => number.get(g.id) === n).length >= TIRE_NIGHTS)
  },
  hotCold: (s) => s.players.filter((p) => qualifyingGamesForPlayer(s, p.id).reduce((n, g) => n + g.scoringEvents.filter((e) => e.scorerId === p.id && (e.points === 2 || e.points === 3)).length, 0) >= HOT_SHOTS).length >= HOT_PLAYERS,
  rules: (s) => !!ruleImpact(s)?.rows.length, // three filmed games on each side of the change
}

export const cardReady = (card: WaitingCard, state: PooleanState): boolean => READY[card](state)
