import { describe, expect, it } from "vitest"
import { clipTitle, clipWhat } from "@/lib/clips"
import type { PooleanState } from "@/lib/types"

const state = { players: [{ id: "z", name: "Zach" }, { id: "l", name: "Lukas" }, { id: "b", name: "Ben" }] } as unknown as PooleanState

describe("clip titles follow the editor's description", () => {
  it("uses the description, with names and the first letter capitalised and no final full stop", () => {
    expect(clipWhat(state, { label: "Dunk", note: "ian dunks on lukas." })).toBe("Ian dunks on Lukas")
    expect(clipWhat(state, { label: "Bucket", note: "zachs signature hook shot" })).toBe("Zachs signature hook shot")
    expect(clipTitle(state, { label: "Dunk", note: "ben assist to zach 3", playerId: "z" })).toBe("Ben assist to Zach 3")
  })
  it("leaves words that only start with a name alone", () => {
    expect(clipWhat(state, { label: "Dunk", note: "off the bench" })).toBe("Off the bench")
  })
  it("falls back to the label and the player without one", () => {
    expect(clipTitle(state, { label: "Dunk", playerId: "z" })).toBe("Dunk, Zach")
    expect(clipWhat(state, { label: "Dunk" })).toBe("Dunk")
  })
})
