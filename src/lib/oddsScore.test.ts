import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

describe("temperature check", async () => {
  const { temperatureCheck, bestTemperature, tempered, logLoss } = await import("@/lib/oddsScore")
  // Calls whose true chance is `truth`, said as `said`: deterministic outcomes in the right proportion.
  const nights = (said: number, truth: number, nightsN = 20, perNight = 10) =>
    Array.from({ length: nightsN }, (_, d) =>
      Array.from({ length: perNight }, (_, k) => ({ date: `2026-07-${String(d + 1).padStart(2, "0")}`, p: said, y: (k + d) % perNight < truth * perNight ? 1 : 0 })),
    ).flat()

  it("pulls an overconfident read toward 50/50 and scores it better", () => {
    const calls = nights(0.9, 0.7)
    expect(bestTemperature(calls)).toBeLessThan(1)
    const c = temperatureCheck(calls)
    expect(c.corrected).toBeLessThan(c.plain)
  })
  it("sharpens a read that is too cautious", () => {
    expect(bestTemperature(nights(0.6, 0.8))).toBeGreaterThan(1)
  })
  it("leaves a calibrated read about where it is", () => {
    expect(Math.abs(bestTemperature(nights(0.7, 0.7)) - 1)).toBeLessThanOrEqual(0.05)
  })
  it("never fits a night on itself: the first nights keep the read as it is", () => {
    const calls = nights(0.9, 0.5, 2, 4)
    const c = temperatureCheck(calls)
    expect(c.corrected).toBeCloseTo(c.plain, 12)
  })
  it("tempering keeps the favourite and maps 50/50 to itself", () => {
    expect(tempered(0.5, 0.6)).toBeCloseTo(0.5, 12)
    expect(tempered(0.8, 0.5)).toBeGreaterThan(0.5)
    expect(tempered(0.8, 0.5)).toBeLessThan(0.8)
    expect(logLoss(0.5, 1)).toBeCloseTo(Math.log(2), 12)
  })
})

it.skipIf(!existsSync(FILE))("scorecard on live data: every night scored from earlier nights only", async () => {
  const state = JSON.parse(readFileSync(FILE, "utf8")) as PooleanState
  const { setPaceGames } = await import("@/lib/per")
  setPaceGames(state.games)
  const m = await import("@/lib/matchup")
  m.setAppGames(state.games)
  const { scorecard, preGameCalls, temperatureCheck, COIN } = await import("@/lib/oddsScore")
  const s = scorecard(state)
  expect(s.nights.length).toBeGreaterThan(5)
  expect(s.nights.reduce((a, n) => a + n.games, 0)).toBe(s.total.games)
  expect(s.total.loss).toBeLessThan(COIN)
  if (process.env.SCORECARD_OUT) writeFileSync(process.env.SCORECARD_OUT, JSON.stringify({ total: s.total, nights: s.nights, temp: temperatureCheck(preGameCalls(state)) }, null, 1))
})
