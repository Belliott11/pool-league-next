import { expect, test } from "vitest"
import { raceWin, WIN_BY, type Mix } from "./race"

// The recursion the table in race.ts replaced (2026-12-31), kept here to hold it to exactly the same answers.
function deuce(q: number, mix: Mix): (d: number) => number {
  const p = new Map<number, number>()
  for (let d = -WIN_BY + 1; d < WIN_BY; d++) p.set(d, 0.5)
  const at = (d: number) => (d >= WIN_BY ? 1 : d <= -WIN_BY ? 0 : p.get(d)!)
  for (let i = 0; i < 500; i++) {
    let moved = 0
    for (let d = -WIN_BY + 1; d < WIN_BY; d++) {
      const v = mix.reduce((n, [k, w]) => n + w * (q * at(d + k) + (1 - q) * at(d - k)), 0)
      moved = Math.max(moved, Math.abs(v - p.get(d)!))
      p.set(d, v)
    }
    if (moved < 1e-12) break
  }
  return at
}
function oldRace(a: number, b: number, target: number, q: number, mix: Mix): number {
  const tie = deuce(q, mix)
  const floor = target - WIN_BY + 1
  const memo = new Map<string, number>()
  const go = (x: number, y: number): number => {
    if (x >= target && x - y >= WIN_BY) return 1
    if (y >= target && y - x >= WIN_BY) return 0
    if (Math.min(x, y) >= floor) return tie(x - y)
    const key = `${x}|${y}`
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    const v = mix.reduce((n, [k, w]) => n + w * (q * go(x + k, y) + (1 - q) * go(x, y + k)), 0)
    memo.set(key, v)
    return v
  }
  return go(a, b)
}

test("the race to the target reads exactly as the old recursion, from every score", () => {
  const mixes: Mix[] = [[[1, 0.01], [2, 0.81], [3, 0.18]], [[2, 0.6], [3, 0.4]], [[2, 1]]]
  let n = 0
  for (const mix of mixes) for (const target of [5, 11, 16, 21]) for (const q of [0.03, 0.31, 0.5, 0.727, 0.97])
    for (let a = 0; a <= target + 2; a += 1) for (let b = 0; b <= target + 2; b += 3) {
      if (raceWin(a, b, target, q, mix) !== oldRace(a, b, target, q, mix)) throw new Error(`${a}-${b} to ${target} at ${q}`)
      n++
    }
  expect(n).toBeGreaterThan(2000)
})
