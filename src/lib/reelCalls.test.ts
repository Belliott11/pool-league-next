import { describe, expect, it } from "vitest"
import { NEAR, nightClose, nightOpen, playCall } from "@/lib/reelCalls"
import type { Clip } from "@/lib/clips"
import type { PooleanState } from "@/lib/types"

const state = {
  players: [{ id: "zach", name: "Zach" }, { id: "ben", name: "Ben" }, { id: "ian", name: "Ian" }, { id: "evan", name: "Evan" }],
  games: [{
    id: "g1", date: "2026-08-10", teamA: ["zach", "ben"], teamB: ["ian", "evan"], winner: "A",
    scoringEvents: [
      { id: "s1", scorerId: "ian", points: 2, videoTime: 10 },
      { id: "s2", scorerId: "zach", points: 3, assistId: "ben", videoTime: 20 },
      { id: "s3", scorerId: "evan", points: 2, made: false, videoTime: 30, blockerId: "ben" },
      { id: "s4", scorerId: "zach", points: 2, videoTime: 40 },
    ],
    turnoverEvents: [], stealEvents: [], foulEvents: [],
  }],
} as unknown as PooleanState
const clip = (time: number, extra: Partial<Clip> = {}): Clip => ({ gameId: "g1", date: "2026-08-10", time, playerId: "zach", kind: "three", label: "3-pointer", score: 4, ...extra })

describe("reel commentary", () => {
  it("calls the play the way the game video words it, then the score", () => {
    const line = playCall(state, clip(20.4))
    expect(line).toMatch(/^Zach hits a 3 off Ben's pass/)
    expect(line).toMatch(/Team A leads 3 to 2\.$/)
  })
  it("a miss gets its line and no score", () => {
    const line = playCall(state, clip(30, { kind: "block", playerId: "ben", label: "Block on Evan" }))
    expect(line).toMatch(/Ben/)
    expect(line).not.toMatch(/leads|Tied/)
  })
  it("the last basket ends the game", () => {
    expect(playCall(state, clip(40))).toMatch(/That's the game, 5 to 2\.$/)
  })
  it("a play the log does not hold falls back to what and who", () => {
    expect(playCall(state, clip(100 + NEAR, { kind: "marked", label: "Highlight" }))).toBe("Highlight, Zach.")
  })
  it("the cards", () => {
    expect(nightOpen("2026-08-10")).toBe("August 10, in sixty seconds.")
    expect(nightClose).not.toMatch(/—/)
  })
})
