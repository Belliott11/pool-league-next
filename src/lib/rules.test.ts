import { describe, expect, it } from "vitest"
import { ruleGaps, rulesForAdam, rulesText } from "@/lib/ruleIdeas"
import type { PooleanState } from "@/lib/types"

const empty = { players: [], games: [] } as unknown as PooleanState

describe("rule gaps", () => {
  it("drops a question once the rulebook answers it", () => {
    const text = rulesText()
    expect(ruleGaps(empty, text).some((g) => g.key === "stall")).toBe(true)
    expect(ruleGaps(empty, text + " there is a 10 second shot clock.").some((g) => g.key === "stall")).toBe(false)
  })
  it("knows the 2026-12-07 rulebook answers game length, the first ball and the ball after free throws", () => {
    const keys = ruleGaps(empty).map((g) => g.key)
    for (const k of ["length", "first-ball", "after-ft"]) expect(keys).not.toContain(k)
  })
  it("drops a question the league answered with a clarification", () => {
    // The rulebook itself answers held ball since 2026-12-08, so ask with its text minus that line.
    const text = rulesText().replace(/there are no jump balls[^.]*\.[^.]*\./i, "")
    const answered = { ...empty, ruleNotes: [{ id: "n", section: "Possession", text: "No jump balls: they grapple for it.", date: "2026-12-07", gap: "held" }] }
    expect(ruleGaps(empty, text).some((g) => g.key === "held")).toBe(true)
    expect(ruleGaps(answered, text).some((g) => g.key === "held")).toBe(false)
  })
})

describe("rules for Adam", () => {
  it("groups the clarifications by section, in rulebook order", () => {
    expect(rulesForAdam(empty)).toBeNull()
    const text = rulesForAdam({ ...empty, ruleNotes: [
      { id: "a", section: "Fouls and penalties", text: "Free throws are dead balls.", date: "2026-11-28" },
      { id: "b", section: "Scoring", text: "First to 21, win by 2.", date: "2026-11-28" },
    ] })!
    expect(text.indexOf("Scoring:")).toBeLessThan(text.indexOf("Fouls and penalties:"))
    expect(text).toContain("- First to 21, win by 2.")
  })
})
