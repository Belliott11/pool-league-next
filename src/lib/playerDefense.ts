import { countsForBeatRate, defenderShare } from "@/lib/beatRate"
import { defendersOf } from "@/lib/matchupRecord"
import { solve } from "@/lib/ridge"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Who stops whom. For every 2 or 3, who was guarding the shooter (the shot's tagged defenders, else the game's matchups list). A
// defender is judged against what the same shooters score on everyone else: points allowed per shot guarded, against those shooters'
// points per shot when anyone else guarded them. A shooter with only a few shots elsewhere leans on the league's points per shot, so
// one hot night does not decide it. Shots guarded by two people count half for each.

export const PRIOR_SHOTS = 10 // a shooter's usual points per shot leans on the league's as if they had this many more shots at it
export const MIN_PAIR_SHOTS = 4 // shots between a defender and a shooter before the pair is listed
export const MIN_RANK_SHOTS = 10 // shots guarded before a defender is ranked

const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3
const ptsOf = (e: ScoringEvent) => (e.made !== false ? e.points : 0)

export interface Pair {
  defenderId: string
  scorerId: string
  shots: number // share-weighted
  allowed: number // points scored, share-weighted
  usual: number // the shooter's points per shot against everyone else (leaning on the league)
  saved: number // (usual - allowed per shot) x shots: points kept off the board
  beaten: number // shots off a beaten defender, share-weighted
}

export interface Defender {
  id: string
  shots: number
  allowed: number
  expected: number // what the same shooters would score on those shots against anyone else
  saved10: number // points saved per 10 shots guarded
  adjusted10: number // the same from one fit of every shooter and defender together (see adjustedDefense)
  beaten: number
  heavy: number // heavily contested shots, share-weighted
  contested: number // shots with a contest level, share-weighted
}

export interface DefenseTable {
  league: number // points per shot, every 2 and 3
  defenders: Defender[]
  pairs: Pair[]
}

export function defenseTable(state: PooleanState): DefenseTable {
  const gs: Game[] = state.games.filter(countsForBeatRate)
  // The shooter's totals over every shot, and over the shots each defender guarded, for "against everyone else".
  const shooter = new Map<string, { pts: number; shots: number }>()
  const pair = new Map<string, { pts: number; shots: number; w: number; wPts: number; beat: number }>()
  const def = new Map<string, { heavy: number; contested: number }>()
  let lp = 0
  let ls = 0
  for (const g of gs)
    for (const e of g.scoringEvents) {
      if (!isShot(e)) continue
      const p = ptsOf(e)
      lp += p
      ls++
      const s = shooter.get(e.scorerId) ?? shooter.set(e.scorerId, { pts: 0, shots: 0 }).get(e.scorerId)!
      s.pts += p
      s.shots++
      const other = g.teamA.includes(e.scorerId) ? g.teamB : g.teamA
      const guards = defendersOf(g, e).filter((d) => other.includes(d))
      const share = e.defenderIds?.length ? defenderShare(e) : 1 / Math.max(1, guards.length)
      for (const d of guards) {
        const key = `${d}|${e.scorerId}`
        const x = pair.get(key) ?? pair.set(key, { pts: 0, shots: 0, w: 0, wPts: 0, beat: 0 }).get(key)!
        x.pts += p
        x.shots++
        x.w += share
        x.wPts += p * share
        if (e.contestLevel === "beat") x.beat += share
        const c = def.get(d) ?? def.set(d, { heavy: 0, contested: 0 }).get(d)!
        if (e.contestLevel) {
          c.contested += share
          if (e.contestLevel === "heavy") c.heavy += share
        }
      }
    }
  const league = ls ? lp / ls : 0
  const pairs: Pair[] = [...pair].map(([key, x]) => {
    const [defenderId, scorerId] = key.split("|")
    const t = shooter.get(scorerId)!
    const elsewhere = { pts: t.pts - x.pts, shots: t.shots - x.shots }
    const usual = (elsewhere.pts + PRIOR_SHOTS * league) / (elsewhere.shots + PRIOR_SHOTS)
    return { defenderId, scorerId, shots: x.w, allowed: x.wPts, usual, saved: usual * x.w - x.wPts, beaten: x.beat }
  })
  const by = new Map<string, Defender>()
  for (const p of pairs) {
    const d = by.get(p.defenderId) ?? by.set(p.defenderId, { id: p.defenderId, shots: 0, allowed: 0, expected: 0, saved10: 0, adjusted10: 0, beaten: 0, heavy: 0, contested: 0 }).get(p.defenderId)!
    d.shots += p.shots
    d.allowed += p.allowed
    d.expected += p.usual * p.shots
    d.beaten += p.beaten
  }
  for (const d of by.values()) {
    d.saved10 = d.shots ? ((d.expected - d.allowed) / d.shots) * 10 : 0
    const c = def.get(d.id)
    d.heavy = c?.heavy ?? 0
    d.contested = c?.contested ?? 0
  }
  const adj = adjustedDefense(gs)
  for (const d of by.values()) d.adjusted10 = (adj.get(d.id) ?? 0) * 10
  return { league, defenders: [...by.values()].sort((a, b) => b.adjusted10 - a.adjusted10 || b.saved10 - a.saved10), pairs }
}

// Where one player stands, as a defender and as a shooter.
export function playerDefense(t: DefenseTable, id: string) {
  const me = t.defenders.find((d) => d.id === id) ?? null
  const ranked = t.defenders.filter((d) => d.shots >= MIN_RANK_SHOTS)
  const rank = ranked.findIndex((d) => d.id === id)
  const perShot = (p: Pair) => p.saved / p.shots
  const guarding = t.pairs.filter((p) => p.defenderId === id && p.shots >= MIN_PAIR_SHOTS).sort((a, b) => perShot(b) - perShot(a))
  const guardedBy = t.pairs.filter((p) => p.scorerId === id && p.shots >= MIN_PAIR_SHOTS).sort((a, b) => perShot(b) - perShot(a))
  return { me, rank: rank >= 0 ? rank + 1 : null, ranked: ranked.length, guarding, guardedBy }
}

// Adjusted defense (asked 2026-12-20, folded into this card rather than a new one): every 2 and 3 in one fit, its points against the
// league's for its value on the shooter's skill plus each defender's (share-weighted), by ridge regression leaning each player toward
// average as if they had PRIOR_SHOTS more shots at it. "Against everyone else" above treats each shooter's other shots as fair, but
// those came against other defenders too; fitting everyone at once takes that out, so a defender who drew the best shooters, or whose
// shooters were only good against weak defenders, is judged fairly. Points kept off per shot guarded (positive is good).
export function adjustedDefense(gs: Game[]): Map<string, number> {
  return adjustedFit(gs).def
}

// Both sides of that one fit. `shoot`: each shooter's points a shot over the league's for the shot's value, against average defenders.
// `faced`: the average of the defenders' adjusted defense over the shots each shooter took (share-weighted), so how hard their guarding
// was. `shots`: 2s and 3s each shooter took in the fit.
export interface AdjustedFit { def: Map<string, number>; shoot: Map<string, number>; faced: Map<string, number>; shots: Map<string, number> }
const fitKept = new WeakMap<Game[], AdjustedFit>()
export function adjustedFit(gs: Game[]): AdjustedFit {
  const have = fitKept.get(gs)
  if (have) return have
  const rows: { cols: [string, number][]; y: number }[] = []
  const val = { 2: { n: 0, p: 0 }, 3: { n: 0, p: 0 } }
  for (const g of gs)
    for (const e of g.scoringEvents) {
      if (!isShot(e)) continue
      const v = val[e.points as 2 | 3]
      v.n++
      v.p += ptsOf(e)
    }
  for (const g of gs)
    for (const e of g.scoringEvents) {
      if (!isShot(e)) continue
      if (!g.teamA.includes(e.scorerId) && !g.teamB.includes(e.scorerId)) continue
      const other = g.teamA.includes(e.scorerId) ? g.teamB : g.teamA
      const guards = defendersOf(g, e).filter((d) => other.includes(d))
      const share = e.defenderIds?.length ? defenderShare(e) : 1 / Math.max(1, guards.length)
      const v = val[e.points as 2 | 3]
      rows.push({ cols: [[`s|${e.scorerId}`, 1], ...guards.map((d) => [`d|${d}`, share] as [string, number])], y: ptsOf(e) - v.p / v.n })
    }
  const keys = [...new Set(rows.flatMap((r) => r.cols.map((c) => c[0])))].sort()
  if (!keys.length) return { def: new Map(), shoot: new Map(), faced: new Map(), shots: new Map() }
  const at = new Map(keys.map((k, i) => [k, i]))
  const A = keys.map((_, i) => keys.map((__, j) => (i === j ? PRIOR_SHOTS : 0)))
  const b = keys.map(() => 0)
  for (const r of rows)
    for (const [k, w] of r.cols) {
      const i = at.get(k)!
      b[i] += w * r.y
      for (const [k2, w2] of r.cols) A[i][at.get(k2)!] += w * w2
    }
  const { x } = solve(A, b)
  const def = new Map(keys.filter((k) => k.startsWith("d|")).map((k) => [k.slice(2), -x[at.get(k)!]]))
  const shoot = new Map(keys.filter((k) => k.startsWith("s|")).map((k) => [k.slice(2), x[at.get(k)!]]))
  const sum = new Map<string, { w: number; v: number; n: number }>()
  for (const r of rows) {
    const id = r.cols[0][0].slice(2)
    const f = sum.get(id) ?? sum.set(id, { w: 0, v: 0, n: 0 }).get(id)!
    f.n++
    for (const [k, w] of r.cols.slice(1)) { f.w += w; f.v += w * (def.get(k.slice(2)) ?? 0) }
  }
  const faced = new Map([...sum].map(([id, f]) => [id, f.w ? f.v / f.w : 0]))
  const shots = new Map([...sum].map(([id, f]) => [id, f.n]))
  const out = { def, shoot, faced, shots }
  fitKept.set(gs, out)
  return out
}
