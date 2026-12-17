import { describe, expect, it } from "vitest"
import { liveThree, LATE } from "@/lib/takeThree"
import type { Game, PooleanState } from "@/lib/types"

// A league where every 2 and 3 is logged on film: the shooters' rates are what they make here.
const shot = (id: string, scorerId: string, points: 2 | 3, made: boolean) => ({ id, scorerId, points, made })
function league(): PooleanState {
  const ev = []
  for (let i = 0; i < 40; i++) ev.push(shot(`s${i}`, i % 2 ? "a1" : "b1", 2, i % 3 !== 0))
  for (let i = 0; i < 30; i++) ev.push(shot(`t${i}`, i % 2 ? "a1" : "b1", 3, i % 3 === 0))
  const filmed = { id: "f", date: "2026-08-01", teamA: ["a1"], teamB: ["b1"], scoringEvents: ev, turnoverEvents: [], stealEvents: [], foulEvents: [], stats: [] } as unknown as Game
  return { players: [{ id: "a1", name: "A" }, { id: "b1", name: "B" }], games: [filmed] } as PooleanState
}
const live = (a: number, b: number): Game =>
  ({ id: "l", date: "2026-12-17", teamA: ["a1"], teamB: ["b1"], liveInProgress: true, liveTarget: 21, liveScores: [{ pid: "a1", points: a }, { pid: "b1", points: b }].filter((s) => s.points), scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [], stats: [] }) as unknown as Game

describe("Take the 3?", () => {
  it("says nothing until a team is within LATE of the target", () => {
    expect(liveThree(league(), live(4, 4))).toBeNull()
  })
  it("late, gives each team the make rate a 3 needs at the score, and their own", () => {
    const s = league()
    const r = liveThree(s, live(21 - LATE, 18))
    expect(r).not.toBeNull()
    expect(r!.map((t) => t.team)).toEqual(["A", "B"])
    for (const t of r!) {
      expect(t.need).toBeGreaterThan(0)
      expect(t.need).toBeLessThan(1)
      expect(t.makes).toBeGreaterThan(0.2)
      expect(["3", "2", "either"]).toContain(t.call)
    }
  })
  it("a team down 3 needs a lower rate on a 3 than when it is up 3", () => {
    const s = league()
    const down = liveThree(s, live(17, 20))!.find((t) => t.team === "A")!
    const up = liveThree(s, live(20, 17))!.find((t) => t.team === "A")!
    expect(down.need).toBeLessThan(up.need)
  })
})
