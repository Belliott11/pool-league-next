import { computeLeaderboard } from "@/lib/legacy-core"
import { metricsFor, scoutCard, type BoardRow, type Line } from "@/lib/scouting"
import { nbaComps, type Comp } from "@/lib/nbaComps"
import type { PooleanState } from "@/lib/types"

// The Player page's "At a glance" numbers (PlayerGlance.tsx here, the profile's glance card in Poolean): where a player stands, how often
// they win, how much they set up and how well they shoot, and one line each on what they do best and what to work on (from the scouting
// report), plus who they play like. Reads the classic layer, so syncLegacy must have run.

type Row = BoardRow & { wins: number; losses: number; ties: number; winPct: number | null; twoWayPer25: number; totals: { pts: number }; shooting: { fga: number; fta?: number } }

// Games a player needs before a standings rank means anything.
export const RANKED_GP = 3

export interface Glance {
  gp: number
  rank: number | null
  ranked: number
  winPct: number | null
  ast: number // assists a game
  ts: number | null // true shooting, whole percent
  best: Line | null
  work: Line | null
  close: Line | null // the close-shot line from Work on, when it is not already the first
  comp: Comp | null
}

export function playerGlance(state: PooleanState, pid: string): Glance | null {
  const board = computeLeaderboard() as Row[]
  const row = board.find((r) => r.player.id === pid) ?? null
  if (!row || row.gp === 0) return null
  const order = board.filter((r) => r.gp >= RANKED_GP).sort((a, b) => b.twoWayPer25 - a.twoWayPer25)
  const at = order.findIndex((r) => r.player.id === pid)
  const metrics = metricsFor(state, board)
  const card = scoutCard(metrics, pid)
  const tsa = row.shooting.fga + 0.44 * (row.shooting.fta ?? 0)
  return {
    gp: row.gp,
    rank: at >= 0 ? at + 1 : null,
    ranked: order.length,
    winPct: row.winPct,
    ast: row.rate.ast,
    ts: tsa > 0 ? Math.round((row.totals.pts / (2 * tsa)) * 100) : null,
    best: card?.strengths[0] ?? null,
    work: card?.workOn[0] ?? null,
    close: card?.workOn.slice(1).find((l) => l.label === "Finishing close shots") ?? null,
    comp: nbaComps(metrics).get(pid) ?? null,
  }
}

/** The scouting report's Work on lines by name, for the suggested summer goals (goalIdeas.ts). */
export function workOnLabels(state: PooleanState, pid: string): string[] {
  return scoutCard(metricsFor(state, computeLeaderboard() as Row[]), pid)?.workOn.map((l) => l.label) ?? []
}
