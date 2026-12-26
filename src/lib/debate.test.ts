import { existsSync, readFileSync } from "node:fs"
import { expect, it, vi } from "vitest"
import type { PooleanState } from "@/lib/types"
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { allTimeRecord, bestAgainst, rowWinner, taleOfTheTape, verdictWords } = await import("@/lib/debate")
const { pairRecord } = await import("@/lib/headToHead")

it("counts every result a player was in", () => {
  const [w, l] = allTimeRecord("ben")
  const { vs, together } = pairRecord("ben", "zach")
  expect(w + l).toBeGreaterThanOrEqual(vs[0] + vs[1] + together[0] + together[1])
  expect(allTimeRecord("nobody-at-all")).toEqual([0, 0])
})

it.skipIf(!existsSync("public/test-data.json"))("gives each row to the better player and counts the verdict", async () => {
  const state = JSON.parse(readFileSync("public/test-data.json", "utf8")) as PooleanState
  ;(await import("@/lib/per")).setPaceGames(state.games)
  ;(await import("@/lib/matchup")).setAppGames(state.games)
  const t = taleOfTheTape(state, "ben", "zach")
  let a = 0, b = 0, close = 0
  for (const r of t.rows) if (r.a !== null && r.b !== null) r.close ? close++ : (r.a > r.b) === r.higher ? a++ : b++
  expect([t.aWins, t.bWins, t.close]).toEqual([a, b, close])
  // Swapping the two swaps the verdict and nothing else.
  const back = taleOfTheTape(state, "zach", "ben")
  expect([back.aWins, back.bWins, back.close]).toEqual([b, a, close])
  for (const g of bestAgainst(state, "ben", "zach")) expect(["ben", "zach"]).toContain(g.id)
})

it("gives a row too close to call to nobody, and says so", () => {
  const row = { label: "x", a: 5, b: 4, text: String, higher: true, note: "", close: false }
  expect([rowWinner(row), rowWinner({ ...row, higher: false }), rowWinner({ ...row, close: true }), rowWinner({ ...row, b: null })]).toEqual(["a", "b", "close", null])
  const v = (aWins: number, bWins: number, close: number) => verdictWords({ rows: [], aWins, bWins, close }, "Ben", "Zach")
  expect(v(3, 1, 6)).toBe("The stats favor Ben, 3 to 1. 6 too close to call.")
  expect(v(0, 2, 0)).toBe("The stats favor Zach, 2 to 0.")
  expect(v(2, 2, 1)).toBe("Dead even, 2 to 2. 1 too close to call.")
  expect(v(0, 0, 4)).toMatch(/^Too close to call/)
  expect(v(0, 0, 0)).toBe("Not enough games to compare yet.")
})
