import { isFilmed } from "@/lib/filmed"
import { CLOSE_CALL, leagueYardstick } from "@/lib/insight"
import type { Game, PooleanState } from "@/lib/types"

// Deserved score (asked 2026-12-31): the score against what each team's shots were worth, shot by shot. A shot is worth what the league
// scores on that kind of shot (insight.ts's yardstick: its type, how guarded it was and from where), so a miss on a good look still counts
// for something. What decided games splits a season's margins the same way; this is one game's own line, so it shows whatever the Filters.

export const MIN_SHOTS = 6

export interface DeservedStep {
  event: string
  by: string
  side: "A" | "B"
  points: 1 | 2 | 3
  made: boolean
  worth: number
  a: number // the score and the deserved score after the shot
  b: number
  xa: number
  xb: number
}
export interface DeservedPlayer { id: string; side: "A" | "B"; shots: number; points: number; worth: number }
export interface Deserved {
  steps: DeservedStep[]
  a: number
  b: number
  xa: number
  xb: number
  verdict: "earned" | "stolen" | "even" // stolen: the shots point to the team that lost; even: within CLOSE_CALL, so either could have won
  players: DeservedPlayer[] // most over what their shots were worth first
}

export function deservedScore(state: PooleanState, g: Game | undefined): Deserved | null {
  if (!g || !isFilmed(g) || g.stoppedEarly) return null
  const worthOf = leagueYardstick(state)
  const shots = g.scoringEvents.filter((e) => g.teamA.includes(e.scorerId) || g.teamB.includes(e.scorerId))
  if (shots.length < MIN_SHOTS) return null
  if (shots.every((e) => typeof e.videoTime === "number")) shots.sort((x, y) => x.videoTime! - y.videoTime!)
  let a = 0
  let b = 0
  let xa = 0
  let xb = 0
  const by = new Map<string, DeservedPlayer>()
  const steps = shots.map((e): DeservedStep => {
    const side = g.teamA.includes(e.scorerId) ? "A" as const : "B" as const
    const made = e.made !== false
    const worth = worthOf(e)
    const got = made ? e.points : 0
    if (side === "A") { a += got; xa += worth } else { b += got; xb += worth }
    const p = by.get(e.scorerId) ?? by.set(e.scorerId, { id: e.scorerId, side, shots: 0, points: 0, worth: 0 }).get(e.scorerId)!
    p.shots++
    p.points += got
    p.worth += worth
    return { event: e.id, by: e.scorerId, side, points: e.points, made, worth, a, b, xa, xb }
  })
  if (a === b) return null
  const gap = xa - xb
  return {
    steps, a, b, xa, xb,
    verdict: Math.abs(gap) < CLOSE_CALL ? "even" : Math.sign(gap) === Math.sign(a - b) ? "earned" : "stolen",
    players: [...by.values()].sort((x, y) => y.points - y.worth - (x.points - x.worth) || x.id.localeCompare(y.id)),
  }
}
