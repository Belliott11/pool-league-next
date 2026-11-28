import { describe, expect, it } from "vitest"
import { headlineClip, namedIn, toneOf, type Tones } from "@/lib/headlineClips"
import type { PooleanState } from "@/lib/types"

const state = (extra: Partial<PooleanState> = {}): PooleanState =>
  ({ players: [{ id: "ben", name: "Ben E" }, { id: "zach", name: "Zach" }, { id: "al", name: "Al" }], games: [], ...extra }) as PooleanState
const tones: Tones = { "Ben carries the night.": ["ben", "good"] }

describe("headline tones and clips", () => {
  it("lets the editor's mark win over the data file, including a mark of no clip", () => {
    expect(toneOf(state(), "Ben carries the night.", tones)).toEqual(["ben", "good"])
    expect(toneOf(state({ headlineTones: { "Ben carries the night.": ["zach", "bad"] } }), "Ben carries the night.", tones)).toEqual(["zach", "bad"])
    expect(toneOf(state({ headlineTones: { "Ben carries the night.": null } } as never), "Ben carries the night.", tones)).toBeUndefined()
  })
  it("finds the players a headline names, in order, by whole first name", () => {
    expect(namedIn(state(), "Zach outscores Ben again.")).toEqual(["zach", "ben"])
    expect(namedIn(state(), "Always close.")).toEqual([])
  })
  it("gives an unmarked headline no clip", () => {
    expect(headlineClip(state(), "Nobody saw that coming.", undefined, tones)).toBeUndefined()
  })
})
