import type { Metrics } from "@/lib/scouting"
import { SAY, SAY_LOW, TRAITS, traitVectors, type Trait } from "@/lib/nbaComps"

// League twins (asked 2026-12-17, "do all" of a day's ideas): each player's closest style in this league and the most unlike one, on the
// same eight traits as "Plays like" (nbaComps.ts), by the angle between them, so style counts and not volume. Same minimums.

export interface Twin {
  id: string
  match: number // -1..1, the cosine of the two styles
  why: string // what they share (twin) or, for the opposite, what the player does on the trait they differ most; empty when nothing stands out
  theirs?: string // the opposite's side of that trait
}
export interface Twins {
  twin: Twin
  opposite: Twin
}

type Vec = Record<Trait, number>
const cos = (a: Vec, b: Vec) => {
  let d = 0
  let na = 0
  let nb = 0
  for (const t of TRAITS) {
    d += a[t] * b[t]
    na += a[t] ** 2
    nb += b[t] ** 2
  }
  return na && nb ? d / Math.sqrt(na * nb) : 0
}

function shared(a: Vec, b: Vec): string {
  const ups = TRAITS.filter((t) => a[t] > 0.1 && b[t] > 0.1).sort((x, y) => a[y] + b[y] - a[x] - b[x]).map((t) => SAY[t])
  const downs = TRAITS.filter((t) => a[t] < -0.1 && b[t] < -0.1).sort((x, y) => a[x] + b[x] - a[y] - b[y]).map((t) => SAY_LOW[t])
  return [...ups, ...downs].slice(0, 2).join(" and ")
}

// The trait where the two are furthest apart, said from the player's side.
function apart(a: Vec, b: Vec): [string, string] | null {
  const t = [...TRAITS].sort((x, y) => Math.abs(b[y] - a[y]) - Math.abs(b[x] - a[x]))[0]
  if (Math.abs(b[t] - a[t]) < 0.2) return null
  return a[t] > b[t] ? [SAY[t], SAY_LOW[t]] : [SAY_LOW[t], SAY[t]]
}

export function leagueTwins(all: Metrics[]): Map<string, Twins> {
  const z = traitVectors(all)
  const out = new Map<string, Twins>()
  const ids = [...z.keys()].sort()
  for (const id of ids) {
    const a = z.get(id)!
    let best: Twin | null = null
    let worst: Twin | null = null
    for (const other of ids) {
      if (other === id) continue
      const s = cos(a, z.get(other)!)
      if (!best || s > best.match) best = { id: other, match: s, why: "" }
      if (!worst || s < worst.match) worst = { id: other, match: s, why: "" }
    }
    if (!best || !worst) continue
    best.why = shared(a, z.get(best.id)!)
    const gap = apart(a, z.get(worst.id)!)
    if (gap) [worst.why, worst.theirs] = gap
    out.set(id, { twin: best, opposite: worst })
  }
  return out
}
