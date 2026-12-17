import { expect, test } from "vitest"
import { eraChance, MIN_GAMES, parseEraKey, eraKey, START, versionsOf } from "@/lib/thenNow"
import { winChanceWith } from "@/lib/winsAdded"

const hist = (means: number[]) => means.map((mean, i) => ({ gameId: `g${i}`, date: `2026-07-${String(i + 1).padStart(2, "0")}`, mean, sd: 1 }))

test("a player's versions: now after their last game, their start after START games, and their peak in between", () => {
  expect(START).toBe(3)
  expect(MIN_GAMES).toBe(3)
  expect(versionsOf("ben", hist([0, 1]))).toEqual([])
  const v = versionsOf("ben", hist([0, 0.2, -0.5, 1, 2.5, 1.5, 0.8]))
  expect(v.map((x) => [x.key, x.when, x.mean, x.games])).toEqual([
    ["ben~now", "now", 0.8, 7],
    ["ben~peak", "peak", 2.5, 5],
    ["ben~start", "start", -0.5, 3],
  ])
  // Too few games for a start that differs from now, and a peak that is now, leave only now.
  expect(versionsOf("ben", hist([0, 1, 2, 3])).map((x) => x.when)).toEqual(["now"])
  // A peak inside the first START games does not count (early ratings swing most).
  expect(versionsOf("zach", hist([5, 0, 0, 0, 0, 0, 0])).map((x) => x.when)).toEqual(["now", "start"])
  // A peak has to beat their start as well as now.
  expect(versionsOf("zach", hist([0, 0, 1, 0.5, 0.2, 0, 0])).map((x) => x.when)).toEqual(["now", "start"])
})

test("the chance comes from the two teams' form added up, with a range from how sure each rating is", () => {
  const v = versionsOf("ben", hist([0, 0.2, -0.5, 1, 2.5, 1.5, 0.8]))
  const peak = v.find((x) => x.when === "peak")!
  const start = v.find((x) => x.when === "start")!
  const c = eraChance([peak], [start], 21)!
  expect(c.chance).toBeCloseTo(winChanceWith(3, 21))
  expect(c.chance).toBeGreaterThan(0.5)
  expect(c.range[0]).toBeCloseTo(winChanceWith(3 - 1.28 * Math.SQRT2, 21))
  expect(c.range[1]).toBeCloseTo(winChanceWith(3 + 1.28 * Math.SQRT2, 21))
  expect(eraChance([peak], [], 21)).toBeNull()
  expect(eraChance([peak, start], [start], 21)).toBeNull() // only even teams
  expect(eraChance([peak], [peak], 21)).toBeNull() // the same version cannot face itself
})

test("an address lists each team's versions and reads back only the ones that exist", () => {
  expect(eraKey(["ben~now", "zach~peak"], ["ben~start"])).toBe("ben~now,zach~peak.ben~start")
  const known = new Set(["ben~now", "ben~start", "zach~peak"])
  expect(parseEraKey("ben~now,zach~peak,nope~now.ben~start,ben~now", known)).toEqual([["ben~now", "zach~peak"], ["ben~start"]])
})
