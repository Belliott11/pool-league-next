import { goalDef, seasonGames, type GoalKind } from "@/lib/goalDefs"
import type { PooleanState } from "@/lib/types"

// Goals that suggest themselves (asked 2026-12-26: the picker started blank while the scouting report already said what to work on).
// Each "Work on" line that a goal can measure becomes one, aimed at the league's number from the same games: the pooled rate for a
// percentage, the middle player for a per-game stat. Someone far off gets a nearer mark (REACH), so it is a summer's work and not a
// different player.

const FROM: Record<string, GoalKind> = {
  Scoring: "ppg",
  Rebounding: "rpg",
  Passing: "apg",
  "Live-ball turnovers": "tovpg",
  Steals: "stocks",
  Shooting: "ts",
  "Finishing at the rim": "closePct",
  "Finishing close shots": "closePct",
  "Shooting off the 3 point line": "threePct",
  "Deep threes": "threePct",
}
export const REACH = 1.5 // the most a goal asks for: half again their number (or a third off it, for turnovers)
const MIN_FIELD = 3 // players with a number before the league has a middle

export interface GoalIdea { kind: GoalKind; target: number; label: string; why: string }

export function goalIdeas(state: PooleanState, pid: string, season: string, workOn: string[], taken: GoalKind[]): GoalIdea[] {
  const out: GoalIdea[] = []
  // Last summer's games, or this one's when they have no film from last summer.
  const film = (s: string) => seasonGames(state, s).filter((g) => g.scoringEvents.length > 0)
  const has = (gs: ReturnType<typeof film>) => gs.some((g) => g.teamA.includes(pid) || g.teamB.includes(pid))
  const before = film(String(Number(season) - 1))
  const last = has(before)
  const games = last ? before : film(season)
  for (const label of workOn) {
    const kind = FROM[label]
    if (!kind || taken.includes(kind) || out.some((x) => x.kind === kind)) continue
    const def = goalDef(kind)!
    const mine = def.value(games, pid).value
    const all = state.players.map((p) => def.value(games, p.id)).filter((v): v is { value: number; n: number } => v.value !== null && v.n > 0)
    const field = def.pct ? all : all.filter((v) => v.n >= def.min)
    if (mine === null || field.length < MIN_FIELD) continue
    const sorted = field.map((v) => v.value).sort((a, b) => a - b)
    const league = def.pct
      ? field.reduce((n, v) => n + v.value * v.n, 0) / field.reduce((n, v) => n + v.n, 0)
      : (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2
    if (def.low ? mine <= league : mine >= league) continue
    const aim = def.low ? Math.max(league, mine / REACH) : mine > 0 ? Math.min(league, mine * REACH) : league
    const target = Math.round(aim / def.step) * def.step
    if (def.low ? target >= mine : target <= mine) continue
    const show = (v: number) => (def.pct ? `${Math.round(v)}%` : v.toFixed(1))
    out.push({ kind, target, label: def.label(target), why: `${last ? "Last summer" : "So far"}: ${show(mine)}. The league: ${show(league)}.` })
  }
  return out
}
