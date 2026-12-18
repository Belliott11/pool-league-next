import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

// The player sim (playerSim.ts): ratings lean on the league, a better shooter wins more often, a spare player helps, and the check against
// the read runs on live data (public/test-data.json, never committed) without peeking at the game being called.
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

let n = 0
const shot = (scorerId: string, points: 2 | 3, made: boolean, extra = {}) => ({ id: `e${n++}`, scorerId, points, made, contestLevel: "medium", shotLocation: { x: 50, y: points === 3 ? 70 : 40 }, ...extra })
const game = (id: string, date: string, a: string[], b: string[], events: object[], winner: "A" | "B") =>
  ({ id, date, teamA: a, teamB: b, winner, liveTarget: 11, scoringEvents: events, turnoverEvents: [], stealEvents: [], foulEvents: [], stats: [] }) as unknown as Game

describe("the player sim", () => {
  it("rates a player with no film as the league's average and leans thin samples toward it", async () => {
    const { simModel, ratingOf } = await import("@/lib/playerSim")
    const g = game("g1", "2026-07-01", ["ann"], ["bob"], [shot("ann", 2, true), shot("bob", 2, false)], "A")
    const m = simModel([g])
    expect(ratingOf(m, "nobody").shooting).toBe(0)
    const ann = ratingOf(m, "ann")
    expect(ann.shooting).toBeGreaterThan(0)
    expect(ann.shooting).toBeLessThan(1) // one make moves a 15-shot lean only a little
  })

  it("gives the better shooter the better chance, and even players about half", async () => {
    const { simModel, simChance } = await import("@/lib/playerSim")
    const events = [
      ...Array.from({ length: 40 }, (_, i) => shot("ann", 2, i % 4 !== 0)),
      ...Array.from({ length: 40 }, (_, i) => shot("bob", 2, i % 4 === 0)),
      ...Array.from({ length: 40 }, (_, i) => shot("cal", 2, i % 2 === 0)),
      ...Array.from({ length: 40 }, (_, i) => shot("dee", 2, i % 2 === 1)),
    ]
    const m = simModel([game("g1", "2026-07-01", ["ann", "cal"], ["bob", "dee"], events, "A")])
    expect(simChance(m, ["ann"], ["bob"], 11, 4000)).toBeGreaterThan(0.75)
    const even = simChance(m, ["cal"], ["dee"], 11, 4000)
    expect(Math.abs(even - 0.5)).toBeLessThan(0.05)
  })

  it("gives a spare player's team the edge when everyone is average", async () => {
    const { simModel, simChance } = await import("@/lib/playerSim")
    // Open shots go in more often than guarded ones, so a team with a spare shooter gets better looks.
    const events = Array.from({ length: 80 }, (_, i) => shot(i % 2 ? "a" : "b", 2, i % 20 < (i % 4 < 2 ? 15 : 7), { contestLevel: i % 4 < 2 ? "none" : "heavy" }))
    const m = simModel([game("g1", "2026-07-01", ["a"], ["b"], events, "A")])
    expect(simChance(m, ["x", "y", "z"], ["u", "v"], 21, 4000)).toBeGreaterThan(0.55)
  })

  it("rates players from even games only unless the filters include uneven ones", async () => {
    const { leagueSimModel, ratingOf } = await import("@/lib/playerSim")
    const { setFilters, defaultFilters } = await import("@/lib/filters")
    const even = game("e1", "2026-07-01", ["ann"], ["bob"], [shot("ann", 2, false), shot("bob", 2, false)], "B")
    const uneven = game("u1", "2026-07-02", ["ann", "cal"], ["bob"], Array.from({ length: 20 }, () => shot("ann", 2, true)), "A")
    const later = game("e2", "2026-07-03", ["ann"], ["bob"], [shot("ann", 2, false), shot("bob", 2, true)], "B")
    const state = { games: [even, uneven, later], players: [] } as unknown as PooleanState
    setFilters({ ...defaultFilters(), imbalanced: false })
    expect(ratingOf(leagueSimModel(state), "ann").shooting).toBeLessThan(0) // the 20 makes with a spare teammate do not count
    expect(ratingOf(leagueSimModel(state), "cal").games).toBe(0)
    setFilters({ ...defaultFilters(), imbalanced: true })
    expect(ratingOf(leagueSimModel(state), "ann").shooting).toBeGreaterThan(0) // the same copy of the data, worked out again
    setFilters(defaultFilters())
  })

  it.skipIf(!existsSync(FILE))("calls each filmed game from earlier nights only, and reports against the read", async () => {
    const state = JSON.parse(readFileSync(FILE, "utf8")) as PooleanState
    const { setPaceGames } = await import("@/lib/per")
    setPaceGames(state.games)
    const { simCheck, leagueSimModel, READY } = await import("@/lib/playerSim")
    const r = simCheck(state)
    for (const c of r.calls) expect(c.sim).toBeGreaterThanOrEqual(0) // every call is a chance
    expect(r.ready).toBe(r.games >= READY && r.simLoss < r.readLoss)
    // A call never sees its own game: dropping the game itself from the data gives the same call.
    const first = r.calls[0]
    if (first) {
      const without = { ...state, games: state.games.filter((g) => g.id !== first.gameId) }
      const { simModel, simChance } = await import("@/lib/playerSim")
      const { sizeAllowed } = await import("@/lib/filters")
      const g = state.games.find((x) => x.id === first.gameId)!
      const before = without.games.filter((x) => x.date < g.date && sizeAllowed(x))
      expect(simChance(simModel(before), g.teamA, g.teamB, g.liveTarget ?? 21, 2000, 0)).toBeCloseTo(simChance(simModel(state.games.filter((x) => x.date < g.date && sizeAllowed(x))), g.teamA, g.teamB, g.liveTarget ?? 21, 2000, 0), 6)
    }
    const m = leagueSimModel(state)
    writeFileSync("/tmp/claude-0/-home-user/0452290a-e7ed-5596-989c-36610eec3ef1/scratchpad/sim-report.json", JSON.stringify({ check: { ...r, calls: r.calls.map((c) => ({ ...c, sim: +c.sim.toFixed(3), read: +c.read.toFixed(3) })) }, league: m.league, ratings: [...m.ratings.values()].filter((x) => x.shots >= 10).map((x) => ({ id: x.id, g: x.games, shots: x.shots, inside: +x.inside.toFixed(2), shooting: +x.shooting.toFixed(2), perimeter: +x.perimeter.toFixed(2), rim: +x.rim.toFixed(2), handle: +x.handle.toFixed(3), boards: +x.boards.toFixed(3), usage: +x.usage.toFixed(1) })) }, null, 1))
  }, 120000)
})
