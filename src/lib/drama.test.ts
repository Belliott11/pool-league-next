import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const made = (id: string, scorerId: string) => ({ id, scorerId, points: 2 as const, made: true })
const game = (id: string, order: string[]): Game =>
  ({ id, date: "2026-07-01", liveTarget: 7, teamA: ["a"], teamB: ["b"], stats: [], turnoverEvents: [], stealEvents: [], foulEvents: [], scoringEvents: order.map((p, i) => made(`${id}${i}`, p)) }) as unknown as Game

describe("game drama", () => {
  // B goes up 6-0, then A scores four in a row to win 8-6: a comeback with a late lead change.
  const comeback = game("c", ["b", "b", "b", "a", "a", "a", "a"])
  // A wins 8-0 without B scoring.
  const rout = game("r", ["a", "a", "a", "a"])
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [comeback, rout] } as unknown as PooleanState

  it("scores a back-and-forth comeback above a rout, and says why", async () => {
    const { dramaRanking, dramaWords } = await import("@/lib/drama")
    const r = dramaRanking(state)
    expect(r[0].gameId).toBe("c")
    expect(r[0].score).toBeGreaterThan(r[1].score)
    expect(r[0].winner).toBe("A")
    expect(r[0].comeback).toBeLessThan(0.3)
    expect(r[0].leadChanges).toBe(1)
    expect(dramaWords(r[0]).join(" ")).toMatch(/came back from/)
    expect(dramaWords(r[1])).toEqual([])
  })
})

// The build works out every game's drama for the published data and ships it (`virtual:drama-seed`); the page uses it only while its
// own games read exactly the same (2026-12-13), so a new basket or another copy of the data is worked out as before.
describe("drama shipped with the build", () => {
  const g1 = game("s1", ["b", "b", "b", "a", "a", "a", "a"])
  const g2 = game("s2", ["a", "a", "a", "a"])
  const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [g1, g2] } as unknown as PooleanState

  it("is used for the same games and ignored for any change", async () => {
    const { dramaSeedFor, setDramaSeed, dramaRanking } = await import("@/lib/drama")
    const seed = dramaSeedFor(state)
    expect(Object.keys(seed.games).sort()).toEqual(["s1", "s2"])
    // A planted answer shows the seed is read for a copy with the same games, and only then.
    const planted = { ...seed, games: { ...seed.games, s2: { ...seed.games.s2!, score: 99 } } }
    setDramaSeed(planted)
    const same = JSON.parse(JSON.stringify(state)) as PooleanState
    expect(dramaRanking(same)[0]).toMatchObject({ gameId: "s2", score: 99 })
    const changed = JSON.parse(JSON.stringify(state)) as PooleanState
    changed.games[1].scoringEvents.push({ id: "x", scorerId: "b", points: 2, made: true } as never)
    expect(dramaRanking(changed).find((d) => d.gameId === "s2")!.score).not.toBe(99)
    setDramaSeed(null)
    expect(dramaRanking(JSON.parse(JSON.stringify(state)))[0].gameId).toBe("s1")
  })
})
