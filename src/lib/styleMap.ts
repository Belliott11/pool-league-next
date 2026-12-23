import { TRAITS, type Trait } from "@/lib/nbaComps"
import type { Shape } from "@/lib/playerShape"

// League style map (asked 2026-12-21): every player as a dot, placed so players with a similar style sit close together. The eight "Plays
// like" traits (playerShape.ts) flattened onto the two directions that spread the league out most (principal components, found by power
// iteration with a fixed start, so the same league always draws the same map). Each direction is named by the traits that pull hardest on it.

export interface StyleMap {
  dots: { id: string; x: number; y: number }[] // -1..1 each way, the middle of the league at 0
  axes: { x: Axis; y: Axis }
  kept: number // share of the spread between players the picture keeps
}
export interface Axis { plus: Trait[]; minus: Trait[] }

type M = number[][]
const times = (m: M, v: number[]) => m.map((r) => r.reduce((s, x, i) => s + x * v[i], 0))
const size = (v: number[]) => Math.hypot(...v)

function top(m: M): { v: number[]; l: number } {
  let v = m.map((_, i) => 1 + i / 10)
  for (let k = 0; k < 500; k++) {
    const w = times(m, v)
    const n = size(w)
    if (n < 1e-12) return { v: v.map(() => 0), l: 0 }
    v = w.map((x) => x / n)
  }
  // The strongest pull always points right (or up), so the map never flips.
  const big = v.reduce((b, x, i) => (Math.abs(x) > Math.abs(v[b]) + 1e-9 ? i : b), 0)
  if (v[big] < 0) v = v.map((x) => -x)
  return { v, l: times(m, v).reduce((s, x, i) => s + x * v[i], 0) }
}

const axis = (v: number[]): Axis => {
  const pick = (sign: 1 | -1) => TRAITS.map((t, i) => ({ t, w: sign * v[i] })).filter((x) => x.w > 0.3).sort((a, b) => b.w - a.w).slice(0, 2).map((x) => x.t)
  return { plus: pick(1), minus: pick(-1) }
}

export function styleMap(shapes: Map<string, Shape>): StyleMap | null {
  const ids = [...shapes.keys()].sort()
  if (ids.length < 4) return null
  const mean = TRAITS.map((t) => ids.reduce((s, id) => s + shapes.get(id)![t], 0) / ids.length)
  const rows = ids.map((id) => TRAITS.map((t, i) => shapes.get(id)![t] - mean[i]))
  const cov: M = TRAITS.map((_, i) => TRAITS.map((_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0) / ids.length))
  const total = cov.reduce((s, r, i) => s + r[i], 0)
  if (total < 1e-9) return null
  const a = top(cov)
  const b = top(cov.map((r, i) => r.map((x, j) => x - a.l * a.v[i] * a.v[j])))
  const at = rows.map((r) => [a, b].map((c) => r.reduce((s, x, i) => s + x * c.v[i], 0)))
  // One scale for both directions, so distance on the picture means the same each way.
  const far = Math.max(1e-9, ...at.flat().map(Math.abs))
  return { dots: ids.map((id, i) => ({ id, x: at[i][0] / far, y: at[i][1] / far })), axes: { x: axis(a.v), y: axis(b.v) }, kept: (a.l + b.l) / total }
}

// The two players closest together on all eight traits, and the player furthest from everyone else.
export function styleWords(shapes: Map<string, Shape>): { pair: [string, string]; loner: string } | null {
  const ids = [...shapes.keys()].sort()
  if (ids.length < 4) return null
  const gap = (a: string, b: string) => Math.hypot(...TRAITS.map((t) => shapes.get(a)![t] - shapes.get(b)![t]))
  let pair: [string, string] = [ids[0], ids[1]]
  for (const a of ids) for (const b of ids) if (a < b && gap(a, b) < gap(...pair) - 1e-9) pair = [a, b]
  const near = (a: string) => Math.min(...ids.filter((b) => b !== a).map((b) => gap(a, b)))
  return { pair, loner: ids.reduce((x, y) => (near(y) > near(x) + 1e-9 ? y : x)) }
}
