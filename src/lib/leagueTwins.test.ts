import { describe, expect, it } from "vitest"
import type { Metrics } from "./scouting"
import { leagueTwins } from "./leagueTwins"

const m = (id: string, o: Partial<Metrics>): Metrics => ({
  id, games: 5, shots: 40, pts: 8, reb: 3, ast: 2, stl: 1, blk: 0.5, liveTov: 1, fg: 0.45, rimFg: 0.5, lineFg: 0.3, deepFg: 0.2,
  rimShare: 0.3, lineShare: 0.2, deepShare: 0.05, beatRate: 0.3, oppFg: 0.45, fgNoBeat: 0.45, beatShare: 0.2, ...o,
})

describe("leagueTwins", () => {
  const all = [
    m("shooter1", { pts: 14, lineShare: 0.6, rimShare: 0.1, ast: 1, reb: 2 }),
    m("shooter2", { pts: 13, lineShare: 0.55, rimShare: 0.12, ast: 1.2, reb: 2.2 }),
    m("big", { pts: 6, lineShare: 0.02, rimShare: 0.7, reb: 7, blk: 2, ast: 1 }),
    m("passer", { pts: 5, ast: 6, lineShare: 0.2, rimShare: 0.3, reb: 3 }),
    m("thin", { games: 1 }),
  ]
  const t = leagueTwins(all)

  it("pairs the two shooters as twins", () => {
    expect(t.get("shooter1")?.twin.id).toBe("shooter2")
    expect(t.get("shooter2")?.twin.id).toBe("shooter1")
  })
  it("finds the most unlike player", () => {
    expect(t.get("shooter1")?.opposite.id).toBe("big")
  })
  it("names what twins share and closeness between -1 and 1", () => {
    const s = t.get("shooter1")!
    expect(s.twin.why).toMatch(/behind the line/)
    expect(s.twin.match).toBeGreaterThan(0.8)
    expect(s.opposite.match).toBeLessThan(0)
    expect(s.opposite.why).not.toBe("")
    expect(s.opposite.theirs).not.toBe(s.opposite.why)
  })
  it("leaves out players below the minimums", () => {
    expect(t.has("thin")).toBe(false)
  })
})
