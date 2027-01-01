import { expect, it } from "vitest"
import { addLook, lookedFor, readLooks, type PlanLooks } from "@/lib/planLooks"

const nights = ["2027-06-10", "2027-06-01", "2026-08-16"]
it("a plan opened between two nights counts for the later one only", () => {
  let l: PlanLooks = {}
  l = addLook(l, "ben", "zach", "2027-02-01")
  l = addLook(l, "ben", "adam", "2027-06-01")
  l = addLook(l, "ben", "evan", "2027-06-05")
  l = addLook(l, "adam", "alex", "2027-05-30")
  expect([...lookedFor(l, "ben", "2027-06-01", nights)].sort()).toEqual(["adam", "zach"])
  expect([...lookedFor(l, "ben", "2027-06-10", nights)]).toEqual(["evan"])
  expect([...lookedFor(l, "ben", "2026-08-16", nights)]).toEqual([]) // never opened before it
  expect([...lookedFor(l, "zach", "2027-06-01", nights)]).toEqual([])
})
it("keeps one a day, the newest twelve, and survives a bad copy", () => {
  let l: PlanLooks = {}
  for (let d = 10; d < 30; d++) l = addLook(addLook(l, "ben", "zach", `2027-05-${d}`), "ben", "zach", `2027-05-${d}`)
  expect(l.ben.zach).toHaveLength(12)
  expect(l.ben.zach.at(-1)).toBe("2027-05-29")
  expect(readLooks("{nope")).toEqual({})
  expect(readLooks("[]")).toEqual({})
  expect(readLooks(null)).toEqual({})
})
