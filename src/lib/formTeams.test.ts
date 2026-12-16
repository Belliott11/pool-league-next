import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

// Keeps the balancer question honest: form and the pre-game read are each scored on games they called from earlier nights only. On
// 2026-11-27: 8 games, form 5, the read 4 (too few to switch; READY_AT is 30).
it.skipIf(!existsSync(FILE))("scores the form rating against the pre-game read on every game both could call", async () => {
  const state = JSON.parse(readFileSync(FILE, "utf8")) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  setPaceGames(state.games)
  const m = await import("@/lib/matchup")
  m.setAppGames(state.games)
  const { formVsRead, teamForm } = await import("@/lib/formTeams")
  const r = formVsRead(state)
  expect(r.games).toBeGreaterThanOrEqual(5)
  expect(r.formRight).toBeLessThanOrEqual(r.games)
  expect(r.readRight).toBeLessThanOrEqual(r.games)
  expect(teamForm(state, ["nobody"])).toBe(0)
}, 300000)

describe("when the balancer switches to the form rating", async () => {
  const { formLeadsAfter, formGapOf, READY_AT } = await import("@/lib/formTeams")
  it("only once form has called more winners over READY_AT games", () => {
    expect(formLeadsAfter({ games: READY_AT - 1, formRight: READY_AT - 1, readRight: 0 })).toBe(false)
    expect(formLeadsAfter({ games: READY_AT, formRight: 20, readRight: 20 })).toBe(false)
    expect(formLeadsAfter({ games: READY_AT, formRight: 21, readRight: 20 })).toBe(true)
  })
  it("turns the gap in form into points of win chance, the bigger the gap the bigger the number", () => {
    const form = new Map([["a", 1], ["b", 0], ["c", 0.5], ["d", 0.5], ["e", -2]])
    expect(formGapOf([["a", "b"], ["c", "d"]], form, 21)).toBeCloseTo(0, 9)
    const small = formGapOf([["a", "c"], ["b", "d"]], form, 21)
    const big = formGapOf([["a", "c"], ["b", "e"]], form, 21)
    expect(small).toBeGreaterThan(0)
    expect(big).toBeGreaterThan(small)
    expect(big).toBeLessThanOrEqual(50)
  })
})
