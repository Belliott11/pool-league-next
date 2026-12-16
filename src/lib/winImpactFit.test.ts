import { describe, expect, it } from "vitest"
import { fit, type Result } from "@/lib/winImpact"

// The fit as it was before the speed pass (2026-12-16), kept here so the faster one is held to exactly the same numbers.
function reference(rows: Result[]) {
  const L2 = 0.05, ITERS = 300, RATE = 0.8
  const sig = (z: number) => 1 / (1 + Math.exp(-z))
  const ids = [...new Set(rows.flatMap((r) => [...r.a, ...r.b]))]
  const at = new Map(ids.map((id, i) => [id, i]))
  const w = new Array(ids.length).fill(0)
  let size = 0
  const n = rows.length || 1
  const xs = rows.map((r) => ({ a: r.a.map((i) => at.get(i)!), b: r.b.map((i) => at.get(i)!), d: r.a.length - r.b.length, y: r.aWon ? 1 : 0 }))
  for (let it = 0; it < ITERS; it++) {
    const g = new Array(ids.length).fill(0)
    let gs = 0
    for (const x of xs) {
      let z = x.d * size
      for (const i of x.a) z += w[i]
      for (const i of x.b) z -= w[i]
      const e = sig(z) - x.y
      for (const i of x.a) g[i] += e
      for (const i of x.b) g[i] -= e
      gs += e * x.d
    }
    for (let i = 0; i < w.length; i++) w[i] -= RATE * (g[i] / n + L2 * w[i])
    size -= RATE * (gs / n + L2 * size)
  }
  return { w: new Map(ids.map((id, i) => [id, w[i]])), size }
}

function league(seed: number, games: number): Result[] {
  let s = seed
  const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
  const players = Array.from({ length: 24 }, (_, i) => `p${i}`)
  return Array.from({ length: games }, (_, i) => {
    const order = [...players].sort(() => rnd() - 0.5)
    const na = 1 + Math.floor(rnd() * 3), nb = 1 + Math.floor(rnd() * 3) // 1 to 3 a side, so uneven teams and the size term are exercised
    return { a: order.slice(0, na), b: order.slice(na, na + nb), aWon: rnd() < 0.5, night: `n${i % 12}` }
  })
}

describe("win impact fit", () => {
  it("gives exactly the numbers of the plain fit, uneven teams included", () => {
    for (const [seed, games] of [[7, 120], [11, 40], [3, 5]]) {
      const rows = league(seed, games)
      const want = reference(rows), got = fit(rows)
      expect(got.size).toBe(want.size)
      expect([...got.w]).toEqual([...want.w])
    }
  })
  it("handles no results", () => {
    expect(fit([])).toEqual(reference([]))
  })
  it("is quick: 91 fits of a summer's results (one, 60 resamples, about 30 nights checked) in well under a second", () => {
    const rows = league(5, 120)
    fit(rows)
    reference(rows)
    // Best of three, interleaved, so a busy machine (the full suite runs files side by side) slows both alike.
    let ms = Infinity
    let ref = Infinity
    for (let k = 0; k < 3; k++) {
      const t = performance.now()
      for (let i = 0; i < 91; i++) fit(rows)
      ms = Math.min(ms, performance.now() - t)
      const r0 = performance.now()
      for (let i = 0; i < 91; i++) reference(rows)
      ref = Math.min(ref, performance.now() - r0)
    }
    expect(ms).toBeLessThan(ref / 1.5)
  })
})
