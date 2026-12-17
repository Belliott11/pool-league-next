import { describe, expect, it } from "vitest"
import { CURRENT, simulateRules } from "@/lib/whatIfRules"

// League rates: each trip scores a 2 with 0.3 and a 3 with 0.06; the favourite wins 70% under the current rules.
const rates = { t2: 0.3, t3: 0.06 }

describe("What-if rules", () => {
  it("matches the favourite's chance it was set to under the current rules", () => {
    const now = simulateRules(CURRENT, rates, 0.7, CURRENT)
    expect(now.favWin).toBeGreaterThan(0.66)
    expect(now.favWin).toBeLessThan(0.74)
  })
  it("a shorter game is shorter and gives the underdog more of a chance", () => {
    const now = simulateRules(CURRENT, rates, 0.7, CURRENT)
    const short = simulateRules({ ...CURRENT, target: 11 }, rates, 0.7, CURRENT)
    expect(short.trips).toBeLessThan(now.trips * 0.65)
    expect(short.favWin).toBeLessThan(now.favWin)
  })
  it("3s worth 4 raise the share of points from 3s", () => {
    const now = simulateRules(CURRENT, rates, 0.7, CURRENT)
    const four = simulateRules({ ...CURRENT, three: 4 }, rates, 0.7, CURRENT)
    expect(four.threeShare).toBeGreaterThan(now.threeShare)
    expect(four.trips).toBeLessThan(now.trips)
  })
  it("win by 1 is never longer than win by 2", () => {
    const now = simulateRules(CURRENT, rates, 0.7, CURRENT)
    const by1 = simulateRules({ ...CURRENT, winBy: 1 }, rates, 0.7, CURRENT)
    expect(by1.trips).toBeLessThanOrEqual(now.trips)
  })
})
