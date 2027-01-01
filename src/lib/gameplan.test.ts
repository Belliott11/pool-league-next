import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

it.skipIf(!existsSync(FILE))("a plan is short, adds up with the shot log, and does not move with the Filters", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  const { setPronouns } = await import("@/lib/pronouns")
  setPronouns(state.players)
  const { gameplan, planned, yourShots, basics, opponentsTonight } = await import("@/lib/gameplan")
  const { setFilters, DEFAULT_FILTERS } = await import("@/lib/filters")
  const all = planned(state, "ben")
  if (process.env.SHOW) console.log(JSON.stringify({ all, mine: state.players.map((p) => [p.id, yourShots(state, p.id)]), basics: basics(state) }, null, 1))
  expect(all.length).toBeGreaterThan(5)
  for (const p of all) {
    expect(p.stop.length).toBeLessThanOrEqual(3)
    expect(p.score.length).toBeLessThanOrEqual(2)
    for (const t of [...p.stop, ...p.score]) {
      expect(t.say + t.why).not.toMatch(/[—!]|undefined|NaN|\bthem\b|\btheir\b|\bthey\b/) // everyone in the league is marked he or she
      expect(t.why).toMatch(/\d/)
    }
  }
  // The same shots counted straight from the log.
  const adam = state.games.filter((g) => g.scoringEvents.length && !g.test).flatMap((g) => g.scoringEvents).filter((e) => e.scorerId === "adam" && e.points > 1)
  expect(all.find((p) => p.id === "adam")!.shots).toBe(adam.length)
  setFilters({ imbalanced: false, outliers: false } as never)
  expect(JSON.stringify(planned({ ...state }, "ben").map((p) => [p.stop, p.score]))).toBe(JSON.stringify(all.map((p) => [p.stop, p.score])))
  setFilters(DEFAULT_FILTERS)
  expect(gameplan(state, "nobody", "ben")).toBeNull()
  expect(opponentsTonight(state, { teamA: ["ben", "evan"], teamB: ["zach", "adam"] }, "ben").ids.sort()).toEqual(["adam", "zach"])
  expect(opponentsTonight(state, { teamA: ["evan"], teamB: ["zach"] }, "ben").ids).toEqual([])
})
