import { describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

describe("night report", () => {
  it("grades by the share of player-nights beaten, A+ to D", async () => {
    const { gradeFor } = await import("@/lib/nightReport")
    expect(gradeFor(0.95)).toBe("A+")
    expect(gradeFor(0.5)).toBe("B")
    expect(gradeFor(0)).toBe("D")
  })

  it("reports the last night: record, points, best play and one to fix", async () => {
    const { setFilters } = await import("@/lib/filters")
    setFilters({ imbalanced: true })
    const { nightReport } = await import("@/lib/nightReport")
    const shot = (id: string, scorerId: string, made: boolean, t: number, d: string) => ({ id, scorerId, points: 2 as const, made, videoTime: t, shotType: "drive", contestLevel: "medium", defenderIds: [d] })
    const game = (id: string, date: string, aMakes: boolean): Game =>
      ({
        id, date, liveTarget: 50, teamA: ["a"], teamB: ["b"], stats: [], turnoverEvents: [], stealEvents: [], foulEvents: [],
        scoringEvents: [shot(`${id}1`, "a", aMakes, 1, "b"), shot(`${id}2`, "a", true, 2, "b"), shot(`${id}3`, "b", false, 3, "a"), shot(`${id}4`, "a", !aMakes, 4, "b")],
      }) as unknown as Game
    const state = { players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games: [game("g1", "2026-07-01", true), game("g2", "2026-07-08", false)] } as unknown as PooleanState
    const r = nightReport(state, "a")!
    expect(r.date).toBe("2026-07-08")
    expect(r.wins).toBe(1)
    expect(r.points).toBe(4)
    expect(r.best?.made).toBe(true)
    expect(r.fix?.made).toBe(false)
    expect(nightReport(state, "nobody")).toBeNull()
    expect(r.grade).not.toBeNull() // a second night is graded against the first
    const first = { ...state, games: state.games.slice(0, 1) } as PooleanState
    expect(nightReport(first, "a")!.grade).toBeNull() // a first night has no usual level to compare with
  })

  it("says how the last night's play to fix went, with a verdict only once there is enough to go on", async () => {
    const { followWords, nightReport } = await import("@/lib/nightReport")
    const names = (n: number, kind: string, g: string) => Array.from({ length: n }, (_, i) => ({ id: `${g}${kind}${i}`, playerId: "a", turnoverType: kind, videoTime: 20 + i }))
    const night = (id: string, date: string, bad: number, other = 0): Game =>
      ({
        id, date, liveTarget: 50, teamA: ["a"], teamB: ["b"], stats: [], stealEvents: [], foulEvents: [], turnoverEvents: [...names(bad, "badPass", id), ...names(other, "lostHandle", id)],
        scoringEvents: [{ id: `${id}s`, scorerId: "a", points: 2, made: true, videoTime: 1 }, { id: `${id}q`, scorerId: "a", points: 2, made: true, videoTime: 3 }, { id: `${id}r`, scorerId: "b", points: 2, made: true, videoTime: 2 }],
      }) as unknown as Game
    const at = (...games: Game[]) => nightReport({ players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], games } as unknown as PooleanState, "a")!
    expect(at(night("g1", "2026-07-01", 3)).followUp).toBeNull() // a first night has nothing to follow up
    expect(at(night("g1", "2026-07-01", 3)).watch).toBe("bad passes")
    const r = at(night("g1", "2026-07-01", 3), night("g2", "2026-07-08", 1, 2)).followUp!
    expect(r).toMatchObject({ what: "bad passes", before: { n: 3, of: 1 }, now: { n: 1, of: 1 }, trend: "better" }) // the lost handles are not counted
    expect(followWords(r, (d) => d)).toBe("Bad passes: 3 in 1 game on 2026-07-01, 1 in 1 game this time. Better.")
    expect(at(night("g1", "2026-07-01", 1), night("g2", "2026-07-08", 0)).followUp!.trend).toBeNull()
  })

  it("grades only against the player's own level, asking below-average players for a small step up", async () => {
    const { barFor, normalCdf } = await import("@/lib/nightReport")
    expect(barFor(-2)).toBeCloseTo(-1.5, 9) // a quarter of the way toward the league average
    expect(barFor(1.5)).toBe(1.5) // above average: their usual is the bar
    expect(normalCdf(0)).toBeCloseTo(0.5, 6)
    expect(normalCdf(1.2816)).toBeCloseTo(0.9, 3)
  })

  it("the brief grade for the Games home is the full report's grade and date, for every player", async () => {
    const fs = await import("node:fs")
    if (!fs.existsSync("public/test-data.json")) return
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const { nightReport, nightGrade } = await import("@/lib/nightReport")
    for (const p of state.players) {
      const r = nightReport(state, p.id)
      expect(nightGrade(state, p.id)).toEqual(r ? { grade: r.grade, date: r.date } : null)
    }
  })
})
