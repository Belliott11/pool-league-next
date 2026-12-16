import { expect, test } from "vitest"
import { LEAN, MIN_GAMES, trioBoard, type Result } from "@/lib/trios"

const r = (a: string[], b: string[], w: "A" | "B"): Result => ({ a, b, w })

test("every three on one team counts, leaned toward even, against what their own records say", () => {
  const results: Result[] = []
  for (let i = 0; i < 5; i++) results.push(r(["x", "y", "z"], ["p", "q", "s"], "A")) // x, y, z win 5 together
  results.push(r(["x", "p"], ["y", "q"], "B")) // a 2 on 2: no trio, but counts in each player's own record
  results.push(r(["x", "y", "z", "t"], ["p", "q", "s"], "B")) // 4 players: four trios inside, one loss each
  const b = trioBoard(results)
  expect(MIN_GAMES).toBe(3)
  const xyz = b.find((t) => t.ids.join() === "x,y,z")!
  expect(xyz.record).toEqual([5, 1])
  expect(xyz.share).toBeCloseTo((5 + LEAN / 2) / (6 + LEAN))
  // x went 5-2 overall, y 6-1 (won the 2 on 2), z 5-1: their average win share is what the trio is held against.
  expect(xyz.alone).toBeCloseTo((5 / 7 + 6 / 7 + 5 / 6) / 3)
  expect(b.find((t) => t.ids.join() === "x,y,t")).toBeUndefined() // one game: under MIN_GAMES
  const pqs = b.find((t) => t.ids.join() === "p,q,s")!
  expect(pqs.record).toEqual([1, 5])
  expect(b[0].ids.join()).toBe("x,y,z") // best leaned share first
})
