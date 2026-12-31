import { describe, expect, it } from "vitest"
import { applyPronouns } from "@/lib/pronouns"

describe("pronouns", () => {
  it("leaves a line alone when nothing is chosen", () => {
    expect(applyPronouns("Pick them last until they prove otherwise.", undefined)).toBe("Pick them last until they prove otherwise.")
  })

  it("switches pronouns and fixes the verbs", () => {
    expect(applyPronouns("Pick them last until they prove otherwise.", "he")).toBe("Pick him last until he proves otherwise.")
    expect(applyPronouns("They are 1-4 and their usual is 7, which they know.", "she")).toBe("She is 1-4 and her usual is 7, which she knows.")
    expect(applyPronouns("It was them, and they were wrong.", "he")).toBe("It was him, and he was wrong.")
  })

  it("does not touch 'of them', which is about things, not the player", () => {
    expect(applyPronouns("A lot of them were tired ones, and they will say so.", "she")).toBe("A lot of them were tired ones, and she will say so.")
  })
})

describe("pronouns with more verbs", () => {
  it.each([
    ["Which shots they take early, late and as a trip drags", "Which shots he takes early, late and as a trip drags"],
    ["Who they win with and against", "Who he wins with and against"],
    ["Did they score, and will they keep going?", "Did he score, and will he keep going?"],
    ["What do they make?", "What does he make?"],
    ["when they're the one on you", "when he's the one on you"],
    ["Where are they now? They aren't here.", "Where is he now? He isn't here."],
    ["A faint zone is one they rarely shoot from", "A faint zone is one he rarely shoots from"],
    ["Every play they made or missed", "Every play he made or missed"],
  ])("%s", (said, he) => expect(applyPronouns(said, "he")).toBe(he))
})
