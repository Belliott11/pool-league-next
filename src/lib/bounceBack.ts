import { countsForBeatRate } from "@/lib/beatRate"
import { qualifyingGamesForPlayer } from "@/lib/stats"
import { orderedActions, type Action } from "@/lib/tripFlow"
import type { PooleanState } from "@/lib/types"

// Bounce-back (asked 2026-12-21): after a player's mistake (a missed 2 or 3, or a live-ball turnover), what their own next play in the
// same game did. Points a shot on that next shot against their points a shot on every shot, leaning on their own by LEAN shots, and how
// often the next play was another mistake against how often any of their plays is one. Filmed games under the Filters, in play order
// (tripFlow.ts's `orderedActions`). The league check compares the same two pooled over everyone; the How page's hot hand check is the
// other side of it (makes after makes).

export const LEAN = 8
export const MIN_AFTER = 8 // mistakes followed by another play before a player is listed
export const THIN = 20

export interface BounceRow {
  id: string
  mistakes: number // followed by another play of theirs
  afterShots: number
  afterPts: number
  afterPps: number // leaned on their own
  pps: number // every shot
  shots: number
  stacked: number // next play was another mistake
  stackRate: number
  mistakeRate: number // any play of theirs is a mistake
  bounce: number // afterPps - pps
  thin: boolean
}
export interface Bounce { rows: BounceRow[]; league: { afterPps: number; pps: number; stackRate: number; mistakeRate: number; mistakes: number } }

const isMistake = (a: Action) => (a.shot ? a.shot.made === false : true)
const ptsOf = (a: Action) => (a.shot && a.shot.made !== false ? a.shot.points : 0)

interface Acc { plays: number; mistakes: number; shots: number; pts: number; after: number; afterShots: number; afterPts: number; stacked: number }
const blank = (): Acc => ({ plays: 0, mistakes: 0, shots: 0, pts: 0, after: 0, afterShots: 0, afterPts: 0, stacked: 0 })

function add(acc: Acc, plays: Action[]) {
  plays.forEach((a, i) => {
    acc.plays++
    if (isMistake(a)) acc.mistakes++
    if (a.shot) {
      acc.shots++
      acc.pts += ptsOf(a)
    }
    const next = plays[i + 1]
    if (!isMistake(a) || !next) return
    acc.after++
    if (isMistake(next)) acc.stacked++
    if (next.shot) {
      acc.afterShots++
      acc.afterPts += ptsOf(next)
    }
  })
}

const cache = new WeakMap<PooleanState, Bounce>()

export function bounceBack(state: PooleanState): Bounce {
  const hit = cache.get(state)
  if (hit) return hit
  const ok = (g: PooleanState["games"][number]) => countsForBeatRate(g) && g.scoringEvents.length > 0
  const league = blank()
  for (const g of state.games.filter(ok)) {
    const by = new Map<string, Action[]>()
    for (const a of orderedActions(g)) (by.get(a.by) ?? by.set(a.by, []).get(a.by)!).push(a)
    for (const plays of by.values()) add(league, plays)
  }
  const rows: BounceRow[] = []
  for (const p of state.players) {
    const acc = blank()
    for (const g of qualifyingGamesForPlayer(state, p.id).filter(ok)) add(acc, orderedActions(g).filter((a) => a.by === p.id))
    if (acc.after < MIN_AFTER || acc.shots === 0) continue
    const pps = acc.pts / acc.shots
    const afterPps = (acc.afterPts + LEAN * pps) / (acc.afterShots + LEAN)
    rows.push({
      id: p.id,
      mistakes: acc.after,
      afterShots: acc.afterShots,
      afterPts: acc.afterPts,
      afterPps,
      pps,
      shots: acc.shots,
      stacked: acc.stacked,
      stackRate: acc.stacked / acc.after,
      mistakeRate: acc.mistakes / acc.plays,
      bounce: afterPps - pps,
      thin: acc.after < THIN,
    })
  }
  rows.sort((a, b) => b.bounce - a.bounce || a.stackRate - b.stackRate)
  const out: Bounce = {
    rows,
    league: {
      afterPps: league.afterShots ? league.afterPts / league.afterShots : 0,
      pps: league.shots ? league.pts / league.shots : 0,
      stackRate: league.after ? league.stacked / league.after : 0,
      mistakeRate: league.plays ? league.mistakes / league.plays : 0,
      mistakes: league.after,
    },
  }
  cache.set(state, out)
  return out
}
