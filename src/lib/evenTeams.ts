import { backtestPick } from "@/lib/matchup"
import { scoreOf } from "@/lib/nightRecap"
import { realSeasonsInOrder } from "@/lib/real"
import type { Game, PooleanState } from "@/lib/types"

// How even were the teams? (Stats page, Matchups tab.) Every result on record, the old site's list and then this site's games after it,
// each with the pre-game call (Team A's chance from earlier nights only, `backtestPick`) and the final score when there is one. Lists: the
// most even and most lopsided matchups on paper, the biggest upsets, and the closest finals and biggest blowouts. Every result counts
// whatever the filters, like records: uneven teams are part of the story here.

export interface Matchup {
  key: string
  date: string
  a: string[]
  b: string[]
  winner: "A" | "B"
  pA: number | null // Team A's pre-game chance, null when the call had too little to go on
  score: [number, number] | null // only when it agrees with who won (a partly filmed game's logged score can disagree)
  gameId: string | null
}

const sorted = (ids: string[]) => [...ids].sort().join(",")

export function matchups(state: PooleanState): Matchup[] {
  const real = realSeasonsInOrder().flatMap((s) => s.games)
  const cutoff = real.reduce((d, r) => (r.date > d ? r.date : d), "")
  const ours = state.games.filter((g) => !g.test && !g.liveInProgress)
  const byTeams = new Map(ours.map((g) => [`${g.date}|${sorted(g.teamA)}|${sorted(g.teamB)}`, g]))
  const out: Matchup[] = []
  const add = (date: string, a: string[], b: string[], winner: "A" | "B", g: Game | null, n: number) => {
    const p = backtestPick(g ?? ({ id: "", date, teamA: a, teamB: b, scoringEvents: [], stats: [] } as unknown as Game))
    let score: [number, number] | null = g && !g.stoppedEarly ? scoreOf(g) : null
    if (score && (score[0] === score[1] || (score[0] > score[1] ? "A" : "B") !== winner)) score = null
    out.push({ key: g?.id ?? `${date}-${n}`, date, a, b, winner, pA: p ?? null, score, gameId: g?.id ?? null })
  }
  real.forEach((r, i) => add(r.date, r.a, r.b, r.w, byTeams.get(`${r.date}|${sorted(r.a)}|${sorted(r.b)}`) ?? null, i))
  ours.forEach((g, i) => {
    if (g.date > cutoff && (g.winner === "A" || g.winner === "B")) add(g.date, g.teamA, g.teamB, g.winner, g, i)
  })
  return out
}

// The favourite's chance, and whether the favourite lost.
export const favChance = (m: Matchup) => (m.pA === null ? null : Math.max(m.pA, 1 - m.pA))
export const isUpset = (m: Matchup) => m.pA !== null && m.pA !== 0.5 && (m.pA > 0.5) !== (m.winner === "A")
const margin = (m: Matchup) => (m.score ? Math.abs(m.score[0] - m.score[1]) : 0)
const newest = (x: Matchup, y: Matchup) => y.date.localeCompare(x.date)

export interface EvenLists {
  even: Matchup[]
  lopsided: Matchup[]
  upsets: Matchup[]
  closest: Matchup[]
  blowouts: Matchup[]
  called: number // results with a pre-game call
  scored: number // results with a final score
  favWon: number // of the called ones with a favourite, how many the favourite won
  favCalls: number
}

export function evenLists(state: PooleanState, n = 5): EvenLists {
  const all = matchups(state)
  const called = all.filter((m) => m.pA !== null)
  const scored = all.filter((m) => m.score)
  const withFav = called.filter((m) => m.pA !== 0.5)
  return {
    even: [...called].sort((x, y) => favChance(x)! - favChance(y)! || newest(x, y)).slice(0, n),
    lopsided: [...called].sort((x, y) => favChance(y)! - favChance(x)! || newest(x, y)).slice(0, n),
    upsets: called.filter(isUpset).sort((x, y) => favChance(y)! - favChance(x)! || newest(x, y)).slice(0, n),
    closest: [...scored].sort((x, y) => margin(x) - margin(y) || newest(x, y)).slice(0, n),
    blowouts: [...scored].sort((x, y) => margin(y) - margin(x) || newest(x, y)).slice(0, n),
    called: called.length,
    scored: scored.length,
    favWon: withFav.filter((m) => !isUpset(m)).length,
    favCalls: withFav.length,
  }
}
