import { filters } from "@/lib/filters"
import { winChanceWith } from "@/lib/winsAdded"
import { currentForm } from "@/lib/form"
import { backtestPick } from "@/lib/matchup"
import type { PooleanState } from "@/lib/types"

// Should the team balancer use the form rating (form.ts)? Today it ranks splits by the pre-game model (matchup.ts), which waits for about
// 100 games before it changes. This keeps score: on every filmed game, called only from earlier nights, did the side with the higher
// combined form rating win, and did the pre-game read's favourite win? The balancer shows each split's form beside its odds, but keeps
// ranking by the read until form has done better over READY_AT games.
export const READY_AT = 30

// Each player's form rating, worked out once per copy of the league data and per filters (the rating follows them).
const cache = new WeakMap<PooleanState, { key: string; m: Map<string, number> }>()
export function formOf(state: PooleanState): Map<string, number> {
  const key = JSON.stringify(filters())
  const kept = cache.get(state)
  if (kept && kept.key === key) return kept.m
  const m = new Map(currentForm(state).rows.map((r) => [r.id, r.mean]))
  cache.set(state, { key, m })
  return m
}
export const teamForm = (state: PooleanState, ids: string[]) => ids.reduce((a, id) => a + (formOf(state).get(id) ?? 0), 0)

export interface FormVsRead {
  games: number // games both could call (form needs an earlier filmed night)
  formRight: number
  readRight: number
}

export function formVsRead(state: PooleanState): FormVsRead {
  let games = 0
  let formRight = 0
  let readRight = 0
  const byDate = new Map<string, Map<string, number>>()
  for (const g of state.games) {
    if (!g.scoringEvents.length || g.liveInProgress || g.test || (g.winner !== "A" && g.winner !== "B")) continue
    const read = backtestPick(g)
    if (read === undefined) continue
    let form = byDate.get(g.date)
    if (!form) {
      const before = { ...state, games: state.games.filter((x) => (x.date || "") < g.date) }
      form = new Map(currentForm(before, undefined, true).rows.map((r) => [r.id, r.mean])) // a model check: every game, whatever the filters
      byDate.set(g.date, form)
    }
    if (!form.size) continue
    const sum = (t: string[]) => t.reduce((a, id) => a + (form!.get(id) ?? 0), 0)
    const diff = sum(g.teamA) - sum(g.teamB)
    if (diff === 0) continue
    games++
    if ((diff > 0) === (g.winner === "A")) formRight++
    if ((read > 0.5) === (g.winner === "A")) readRight++
  }
  return { games, formRight, readRight }
}

// Once the form rating has called more winners than the read over READY_AT games, the balancer ranks splits by form (balance.ts):
// each pair of teams' gap in combined form turned into points of win chance (winChanceWith, as Wins added does).
export const formLeadsAfter = (r: FormVsRead) => r.games >= READY_AT && r.formRight > r.readRight
const leadCache = new WeakMap<PooleanState, boolean>()
export function formLeads(state: PooleanState): boolean {
  let v = leadCache.get(state)
  if (v === undefined) leadCache.set(state, (v = formLeadsAfter(formVsRead(state))))
  return v
}
export function formGapOf(teams: string[][], form: Map<string, number>, target: number, adjust: (pA: number, a: string[], b: string[]) => number = (p) => p): number {
  const sum = (t: string[]) => t.reduce((a, id) => a + (form.get(id) ?? 0), 0)
  let worst = 0
  for (let i = 0; i < teams.length; i++)
    for (let j = i + 1; j < teams.length; j++) worst = Math.max(worst, Math.abs(adjust(winChanceWith(sum(teams[i]) - sum(teams[j]), target), teams[i], teams[j]) - 0.5) * 100)
  return worst
}
