import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

let n = 0
const shot = (scorerId: string, points: number, made: boolean) => ({ id: `e${n++}`, scorerId, points, made, defenderIds: [] })
const game = (id: string, teamA: string[], teamB: string[], scoringEvents: unknown[]) =>
  ({ id, date: "2027-06-01", teamA, teamB, winner: "A", stats: [], foulEvents: [], turnoverEvents: [], stealEvents: [], scoringEvents }) as unknown as Game
const league = (games: Game[]) => ({ players: [...new Set(games.flatMap((g) => [...g.teamA, ...g.teamB]))].map((id) => ({ id, name: id })), games }) as unknown as PooleanState
// Team A makes `a` of its trips and Team B `b`, everyone else misses (out of bounds, a new trip each time).
const trips = (teamA: string[], teamB: string[], a: number, b: number, of = 10) => [
  ...Array.from({ length: of }, (_, i) => shot(teamA[i % teamA.length], 2, i < a)),
  ...Array.from({ length: of }, (_, i) => shot(teamB[i % teamB.length], 2, i < b)),
]

describe("adjusted net rating", () => {
  it("splits a team's margin evenly between teammates and mirrors it on the other side", async () => {
    const { netRating } = await import("@/lib/netRating")
    const gs = [1, 2].map((i) => game(`g${i}`, ["x", "w"], ["y", "z"], trips(["x", "w"], ["y", "z"], 8, 2)))
    const { rows } = netRating(league(gs), 2, undefined, false)
    const by = Object.fromEntries(rows.map((r) => [r.id, r]))
    expect(by.x.net).toBeGreaterThan(0)
    expect(by.x.net).toBeCloseTo(by.w.net)
    expect(by.y.net).toBeCloseTo(-by.x.net)
    expect(by.x.off).toBeGreaterThan(0)
    expect(by.x.def).toBeGreaterThan(0) // they allowed less than the league, which is good defense
    expect(by.x.net).toBeCloseTo(by.x.off + by.x.def)
    // Leaned toward zero: less than the raw on-court margin.
    expect(by.x.net).toBeLessThan(by.x.raw)
    expect(by.x.lo).toBeLessThan(by.x.net)
    expect(by.x.hi).toBeGreaterThan(by.x.net)
  })

  it("credits the player who wins with everyone, not the teammates who happened to be with them", async () => {
    const { netRating } = await import("@/lib/netRating")
    // s wins every game by the same score, whoever is beside them; p, q and r each win once and lose twice.
    const gs = [
      game("g1", ["s", "p"], ["q", "r"], trips(["s", "p"], ["q", "r"], 7, 3)),
      game("g2", ["s", "q"], ["p", "r"], trips(["s", "q"], ["p", "r"], 7, 3)),
      game("g3", ["s", "r"], ["p", "q"], trips(["s", "r"], ["p", "q"], 7, 3)),
    ]
    const { rows } = netRating(league(gs), 2, undefined, false)
    const by = Object.fromEntries(rows.map((r) => [r.id, r]))
    expect(rows[0].id).toBe("s")
    expect(by.p.net).toBeCloseTo(by.q.net)
    expect(by.q.net).toBeCloseTo(by.r.net)
    // Raw on-court margin charges p, q and r for losing twice; adjusted, the losses go mostly to s's opponents' side of the ledger.
    expect(by.p.raw).toBeLessThan(by.p.net)
  })

  it("narrows the range with more trips and needs two games", async () => {
    const { netRating, MIN_GAMES } = await import("@/lib/netRating")
    const two = [1, 2].map((i) => game(`g${i}`, ["x", "w"], ["y", "z"], trips(["x", "w"], ["y", "z"], 6, 4)))
    const six = [1, 2, 3, 4, 5, 6].map((i) => game(`g${i}`, ["x", "w"], ["y", "z"], trips(["x", "w"], ["y", "z"], 6, 4)))
    const w = (s: PooleanState) => { const r = netRating(s, 2, undefined, false).rows.find((x) => x.id === "x")!; return r.hi - r.lo }
    expect(w(league(six))).toBeLessThan(w(league(two)))
    expect(MIN_GAMES).toBe(2)
    expect(netRating(league(two.slice(0, 1))).rows).toEqual([])
  })

  it("calls held-out games better than even when one player keeps winning", async () => {
    const { holdOut } = await import("@/lib/netRating")
    const others = ["p", "q", "r", "t"]
    const gs = others.flatMap((m, i) => {
      const rest = others.filter((o) => o !== m)
      return [game(`h${i}a`, ["s", m], rest.slice(0, 2), trips(["s", m], rest.slice(0, 2), 8, 2)), game(`h${i}b`, rest.slice(1), ["s", m], trips(rest.slice(1), ["s", m], 2, 8))]
    })
    const h = holdOut(league(gs))
    expect(h.games).toBe(8)
    expect(h.fit).toBeLessThan(h.even)
  })

  it("starts each player's defense from their own plays, so a stopper is not blamed for a teammate's man", async () => {
    const { netRating } = await import("@/lib/netRating")
    // y and z score on every trip against w, and miss every one against x, in both games: x and w are never apart.
    const guarded = (scorer: string, d: string, made: boolean) => ({ ...shot(scorer, 2, made), defenderIds: [d], contestLevel: "heavy" })
    const evs = () => [
      ...Array.from({ length: 10 }, (_, i) => (i % 2 ? guarded("y", "x", false) : guarded("z", "w", true))),
      ...Array.from({ length: 10 }, (_, i) => shot(i % 2 ? "x" : "w", 2, i < 6)), // 12 to 10, so Points added counts it (it leaves tied games out)
    ]
    const gs = [1, 2].map((i) => game(`b${i}`, ["x", "w"], ["y", "z"], evs()))
    const by = Object.fromEntries(netRating(league(gs)).rows.map((r) => [r.id, r]))
    expect(by.x.def).toBeGreaterThan(by.w.def)
    // Without the starting point the two could not be told apart.
    const flat = Object.fromEntries(netRating(league(gs), 2, undefined, false).rows.map((r) => [r.id, r]))
    expect(flat.x.def).toBeCloseTo(flat.w.def)
  })

  it("splits the net into parts that add back to it, and credits offensive rebounds to the rebounding part", async () => {
    const { netRating, PARTS } = await import("@/lib/netRating")
    // x and w miss as often as y and z, but keep every miss in bounds and score off it; y and z lose theirs.
    const kept = (s: string, r: string) => ({ ...shot(s, 2, false), rebounderId: r })
    const evs = () => [
      ...Array.from({ length: 6 }, (_, i) => [kept(i % 2 ? "x" : "w", i % 2 ? "w" : "x"), shot(i % 2 ? "x" : "w", 2, true)]).flat(),
      ...Array.from({ length: 6 }, (_, i) => [kept(i % 2 ? "y" : "z", i % 2 ? "x" : "w"), shot(i % 2 ? "y" : "z", 2, i < 2)]).flat(),
    ]
    const gs = [1, 2].map((i) => game(`r${i}`, ["x", "w"], ["y", "z"], evs()))
    const { rows } = netRating(league(gs), 2, undefined, false)
    for (const r of rows) {
      expect(PARTS.reduce((n, p) => n + r.parts[p].off + r.parts[p].def, 0)).toBeCloseTo(r.net)
      expect(r.expected).toBeCloseTo(r.net - r.parts.making.off - r.parts.making.def)
    }
    const x = rows.find((r) => r.id === "x")!
    expect(x.parts.rebounds.off).toBeGreaterThan(0)
  })
})
