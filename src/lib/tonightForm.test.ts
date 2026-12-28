import fs from "node:fs"
import { describe, expect, it, vi } from "vitest"
import { MOST, fitNight, nightMovers, nightsSoFar, nightWeights, pastCalls, tonightForm, withTonight, type PastCall, type TonightGame } from "@/lib/tonightForm"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} })
const even = () => 0.5
const g = (a: string, b: string, w: "A" | "B", points: Record<string, number> = {}): TonightGame => ({ a: [...a], b: [...b], w, points })
const sig = (z: number) => 1 / (1 + Math.exp(-z))

describe("how tonight is going", () => {
  it("results are the team's, points tell teammates apart, and an unscored game says nothing about points", () => {
    const f = nightsSoFar([g("ab", "cd", "A", { a: 15, b: 1, c: 10, d: 0 }), g("ab", "cd", "A")], even)
    expect(f.get("a")!.result).toBeCloseTo(1 / 3, 9)
    expect(f.get("a")!.result).toBe(f.get("b")!.result)
    expect(f.get("a")!.points).toBeCloseTo(0.5, 9)
    expect(f.get("c")!.points).toBeGreaterThan(f.get("d")!.points)
  })
  it("winning as expected says little, an upset says more", () => {
    const by = (p: number) => nightsSoFar([g("a", "b", "A")], () => p).get("a")!.result
    expect(by(0.2)).toBeGreaterThan(by(0.9) * 5)
  })
  it("moves the odds the same either way round, up to a limit, and not at all at weight zero", () => {
    const f = new Map([["a", 0.4], ["b", 0.9], ["x", -0.9]])
    expect(withTonight(0.5, ["a"], ["q"], f)).toBeCloseTo(sig(0.4), 9)
    expect(withTonight(0.5, ["q"], ["a"], f)).toBeCloseTo(1 - sig(0.4), 9)
    expect(withTonight(0.5, ["b"], ["x"], f)).toBeCloseTo(sig(MOST), 9)
    const none = tonightForm([g("a", "b", "A", { a: 9 })], even, { result: 0, points: 0 })
    expect(withTonight(0.7, ["a"], ["b"], none)).toBeCloseTo(0.7, 9)
  })
  it("names at most two each way", () => {
    const f = new Map([["a", 0.5], ["b", 0.4], ["c", 0.3], ["d", 0.05], ["e", -0.4]])
    expect(nightMovers(f, [..."abcde"])).toEqual({ up: ["a", "b"], down: ["e"] })
  })
})

describe("the weight is as much as it helped", () => {
  const calls = (n: number, right: number, k: "result" | "points"): PastCall[] =>
    Array.from({ length: n }, (_, i) => ({ p: 0.5, result: 0, points: 0, [k]: i % 2 ? 1 : -1, won: (i % 2 === 1) === (i < n * right) }))
  it("nothing to go on, no help or the wrong way: zero", () => {
    expect(fitNight([])).toEqual({ result: 0, points: 0, games: 0 })
    expect(fitNight(calls(40, 0.5, "result")).result).toBe(0)
    expect(fitNight(calls(40, 0.3, "points")).points).toBe(0)
  })
  it("help counts, more so with more games, and only for the half that helped", () => {
    const few = fitNight(calls(10, 0.8, "points")), many = fitNight(calls(200, 0.8, "points"))
    expect(few.points).toBeGreaterThan(0.2)
    expect(many.points).toBeGreaterThan(few.points)
    expect(Math.abs(many.points - Math.log(4))).toBeLessThan(0.1)
    expect(many.result).toBe(0)
  })
  const live = "public/test-data.json"
  it.skipIf(!fs.existsSync(live))("on live data: at or better than ignoring the night", () => {
    const j = JSON.parse(fs.readFileSync(live, "utf8"))
    const state = (j.state ?? j) as PooleanState
    const c = pastCalls(state), w = nightWeights(state)
    const loss = (r: number, p: number) => c.reduce((n, x) => { const q = withTonight(x.p, ["a"], [], new Map([["a", r * x.result + p * x.points]])); return n - Math.log(x.won ? q : 1 - q) }, 0) / c.length
    if (process.env.SHOW) fs.writeFileSync(process.env.SHOW, JSON.stringify({ w, now: loss(w.result, w.points), without: loss(0, 0) }))
    expect(c.length).toBeGreaterThan(30)
    expect(loss(w.result, w.points)).toBeLessThanOrEqual(loss(0, 0))
  })
})
