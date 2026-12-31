import { expect, test } from "vitest"
import { splitFew } from "@/lib/fewShots"

const row = (id: string | null, from: number | null, to: number | null) => ({ id, from, to })
const rows = [row(null, 1, 1), row("a", 1, 2), row("b", null, 1), row("c", 1, null)]

test("players short on one side fold, the league and the picked player stay", () => {
  expect(splitFew(rows).few.map((r) => r.id)).toEqual(["b", "c"])
  expect(splitFew(rows).full.map((r) => r.id)).toEqual([null, "a"])
  expect(splitFew(rows, "b").full.map((r) => r.id)).toEqual([null, "a", "b"])
  expect(splitFew([rows[0], rows[2]]).few).toEqual([])
})
