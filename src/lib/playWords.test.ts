import { describe, expect, it } from "vitest"
import { shotSentence, turnoverSentence, type ShotWords } from "@/lib/playWords"

const name = (id: string) => id[0].toUpperCase() + id.slice(1)
const shot = (s: Partial<ShotWords>): ShotWords => ({ player: "zach", points: 2, made: true, shotType: null, passer: null, defenders: [], contest: null, blocker: null, end: null, rebounder: null, ...s })

describe("plays told as sentences", () => {
  it("names the pass and the defender beaten on a make", () => {
    expect(shotSentence(shot({ points: 3, passer: "ben", defenders: ["ian"], contest: "beat" }), name)).toBe("Zach hits a 3 off Ben's pass after getting past Ian.")
  })
  it("says where a miss went", () => {
    expect(shotSentence(shot({ points: 3, made: false, contest: "none", end: "out" }), name)).toBe("Zach misses a 3 wide open. It goes out of bounds.")
    expect(shotSentence(shot({ made: false, shotType: "drive", defenders: ["ian"], contest: "heavy", rebounder: "ian", end: "lost" }), name)).toBe(
      "Zach misses on the drive with Ian all over it. Ian grabs the board.",
    )
    expect(shotSentence(shot({ made: false, rebounder: "ben", end: "kept" }), name)).toBe("Zach misses a 2. Ben keeps it alive.")
  })
  it("tells a block from the blocker's side", () => {
    expect(shotSentence(shot({ player: "ben", made: false, shotType: "drive", blocker: "ian", defenders: ["ian"] }), name)).toBe("Ian blocks Ben's drive.")
  })
  it("does not say off the catch twice on an assisted catch and shoot", () => {
    expect(shotSentence(shot({ shotType: "catchAndShoot", passer: "ben" }), name)).toBe("Zach hits a 2 off Ben's pass.")
  })
  it("never adds a verdict to a free throw, and words turnovers", () => {
    expect(shotSentence(shot({ points: 1, made: false, rebounder: "ben" }), name)).toBe("Zach misses a free throw.")
    expect(turnoverSentence("zach", "ian", name)).toBe("Ian picks off Zach.")
    expect(turnoverSentence("zach", null, name)).toBe("Zach turns it over.")
  })
})
