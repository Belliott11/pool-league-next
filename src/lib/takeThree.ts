import { breakEvenThree, leagueShooter, playerShooter, possessionOdds, tripRates } from "@/lib/shotChoice"
import { DEFAULT_TARGET } from "@/lib/live"
import type { Game, PooleanState } from "@/lib/types"

// "Take the 3?" on the live screens: late in a game, how often a 3 has to go in to beat a 2 at the score, for each team with the ball,
// against how often that team's players make 3s (each leaned on the league's by PRIOR_SHOTS, averaged over the team). The same race
// to the target that knows who has the ball as the Stats page's "Is a 3 worth it?" card (shotChoice.ts).
export const LATE = 6 // shown once either team is this close to the target
const EVEN = 0.02 // within this of the need, it is a coin flip

export interface ThreeCall {
  team: "A" | "B"
  need: number // the 3s made share that matches a 2
  makes: number // the team's 3s made share
  call: "3" | "2" | "either"
}

const tables = new Map<string, ReturnType<typeof possessionOdds>>()
function oddsFor(state: PooleanState, target: number) {
  const { t2, t3 } = tripRates(state)
  const key = `${target}|${t2.toFixed(4)}|${t3.toFixed(4)}`
  let W = tables.get(key)
  if (!W) tables.set(key, (W = possessionOdds(target, t2, t3)))
  return W
}

const scoreOf = (g: Game, ids: string[]) => [...(g.liveScores ?? []), ...(g.scorekeeperScores ?? [])].filter((s) => ids.includes(s.pid)).reduce((n, s) => n + s.points, 0)

export function liveThree(state: PooleanState, game: Game): ThreeCall[] | null {
  return threeCalls(state, game.teamA, game.teamB, scoreOf(game, game.teamA), scoreOf(game, game.teamB), game.liveTarget || DEFAULT_TARGET)
}

// The same from the teams and the score, for an app whose games are kept in another shape (Poolean's live scoreboard).
export function threeCalls(state: PooleanState, teamA: string[], teamB: string[], a: number, b: number, target: number): ThreeCall[] | null {
  if (Math.max(a, b) < target - LATE || Math.max(a, b) >= target) return null
  const W = oddsFor(state, target)
  const league = leagueShooter(state)
  const out: ThreeCall[] = []
  for (const [team, ids, us, them] of [["A", teamA, a, b], ["B", teamB, b, a]] as const) {
    if (!ids.length) continue
    const shooters = ids.map((id) => playerShooter(state, id, league))
    const avg = (k: "p2" | "p3" | "keep2" | "keep3" | "oob2" | "oob3") => shooters.reduce((n, s) => n + s[k], 0) / shooters.length
    const s = { p2: avg("p2"), p3: avg("p3"), keep2: avg("keep2"), keep3: avg("keep3"), oob2: avg("oob2"), oob3: avg("oob3") }
    const need = breakEvenThree(W, us, them, s)
    if (need === null) continue
    out.push({ team, need, makes: s.p3, call: s.p3 > need + EVEN ? "3" : s.p3 < need - EVEN ? "2" : "either" })
  }
  return out.length ? out : null
}
