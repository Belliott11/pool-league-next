import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { dumbbellScale } from "./dumbbellScale"

// The scales behind the two-dot charts and the redrawn tables (2026-12-31).
test("a rating's scale always has zero on it, and every value fits", () => {
  for (const values of [[0.2, 1.3, -0.8], [0.4, 0.9], [-2.2, -0.1], [], [null, 4.4, -3.9]]) {
    const s = dumbbellScale("signed", values)
    expect(s.ticks).toContain(0)
    for (const v of values) if (v !== null) { expect(s.at(v)).toBeGreaterThanOrEqual(3); expect(s.at(v)).toBeLessThanOrEqual(97) }
    expect(s.ticks.length).toBeLessThanOrEqual(7)
  }
  expect(dumbbellScale("signed", [1]).change(-0.34)).toBe("−0.3")
})

test("a rate reads as a percentage from zero, and points a shot as before", () => {
  const p = dumbbellScale("pct", [0.28, 0.42])
  expect(p.ticks.map(p.tick)).toEqual(["0%", "20%", "40%"])
  expect(p.change(0.06)).toBe("+6")
  expect(dumbbellScale("pct", [0.71]).at(1)).toBeGreaterThan(97) // 71% scales to 80%
  const q = dumbbellScale("points", [0.38, 1.36])
  expect(q.ticks).toEqual([0, 0.5, 1, 1.5])
  expect(q.at(1.5)).toBeCloseTo(97)
  expect(q.value(0.5)).toBe("0.50")
})

test("second chances: a basket soon after counts, a rebound with no time is set apart", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const { syncLegacy } = await import("@/lib/legacy")
  const { DEFAULT_TOGGLES } = await import("@/lib/toggles")
  const { secondChances } = await import("@/lib/secondChances")
  const miss = (id: string, videoTime: number | null, rebounderId: string) => ({ id, scorerId: "a", points: 2, made: false, videoTime, rebounderId })
  const make = (id: string, scorerId: string, videoTime: number) => ({ id, scorerId, points: 2, made: true, videoTime })
  const g = { id: "g", date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], stats: [], winner: "A",
    scoringEvents: [miss("1", 10, "c"), make("2", "c", 12), miss("3", 100, "c"), make("4", "b", 103), miss("5", null, "c"), miss("6", 200, "b")] }
  syncLegacy({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id })), games: [g], masterVideos: [] } as never, DEFAULT_TOGGLES)
  // b's rebound of a's miss is a defensive one, so only c has any.
  expect(secondChances()).toEqual([{ id: "c", boards: 3, scored: 1, nothing: 1, untimed: 1, share: 0.5 }])
})

test("who's improving names the part that rose most and the one that fell most", async () => {
  const { improving } = await import("@/lib/improving")
  const { PARTS } = await import("@/lib/form")
  const file = "public/test-data.json"
  if (!fs.existsSync(file)) return
  for (const r of improving(JSON.parse(fs.readFileSync(file, "utf8"))))
    for (const p of PARTS) { expect(r.parts[r.top]).toBeGreaterThanOrEqual(r.parts[p]); expect(r.parts[r.low]).toBeLessThanOrEqual(r.parts[p]) }
})
