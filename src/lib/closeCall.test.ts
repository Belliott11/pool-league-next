import { existsSync, readFileSync } from "node:fs"
import { expect, it, vi } from "vitest"
import type { PooleanState } from "@/lib/types"
import { errors, places, tooClose, type Obs } from "./closeCall"
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const games = (...xs: number[]): Obs[] => xs.map((x) => ({ x, w: 1 }))

it("measures how far a number is likely off, tighter with more games", () => {
  const e = errors(new Map([["a", games(4, 6, 4, 6)], ["b", games(4, 6, 4, 6, 4, 6, 4, 6)], ["c", games(5)]]))
  // Every game misses its player's 5 by 1; with one player that is the usual standard error, pooled here.
  expect(e.get("a")!).toBeCloseTo(Math.sqrt(12 / (3 + 7) / 4))
  expect(e.get("b")! / e.get("a")!).toBeCloseTo(Math.SQRT1_2)
  expect(e.get("c")!).toBeGreaterThan(e.get("a")!)
})

it("says nothing on too few games", () => {
  expect(errors(new Map([["a", games(4, 6)], ["b", games(3, 9)]])).size).toBe(0)
})

it("covers the truth about as often as it says", () => {
  // Six players with a known level, eight games each: their range should hold the level about 80% of the time.
  let seed = 7
  const u = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const normal = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u())
  let held = 0, all = 0
  for (let run = 0; run < 400; run++) {
    const m = new Map(Array.from({ length: 6 }, (_, i) => [String(i), Array.from({ length: 8 }, () => ({ x: i + 2 * normal(), w: 1 }))]))
    const e = errors(m)
    for (const [id, gs] of m) {
      const v = gs.reduce((n, g) => n + g.x, 0) / gs.length
      all++
      if (Math.abs(v - Number(id)) < 1.28 * e.get(id)!) held++
    }
  }
  expect(held / all).toBeGreaterThan(0.76)
  expect(held / all).toBeLessThan(0.84)
})

it("shares a place with the top of the group until someone is clearly behind", () => {
  const r = (value: number, se: number | null = 1) => ({ value, se })
  expect(places([r(10), r(9.5), r(9.2), r(5), r(1)]).map((p) => `${p.tied ? "T" : ""}${p.place}`)).toEqual(["T1", "T1", "T1", "4", "5"])
  // Plain counts tie only when equal; smaller-is-better lists work the same way round.
  expect(places([r(12, null), r(9, null), r(9, null)]).map((p) => p.place)).toEqual([1, 2, 2])
  expect(places([r(1), r(1.5), r(6)]).map((p) => p.place)).toEqual([1, 1, 3])
  expect(tooClose(r(3, null), r(4, 1))).toBe(false)
})

it.skipIf(!existsSync("public/test-data.json"))("gives every leaderboard number a range built from the same games as the number", async () => {
  const state = JSON.parse(readFileSync("public/test-data.json", "utf8")) as PooleanState
  ;(await import("@/lib/per")).setPaceGames(state.games)
  const { rankBoard, rangeWords, STATS } = await import("@/lib/rankBoard")
  for (const d of STATS) {
    const rows = rankBoard(state, d.key, "all")
    for (const x of rows) {
      if (d.kind === "count") expect(x.se).toBeNull()
      else {
        expect(x.se, `${d.key} ${x.id}`).toBeGreaterThan(0)
        expect(rangeWords(d, x)).not.toMatch(/NaN|Infinity|[-+]0\.0+( |$)/)
      }
    }
  }
})
