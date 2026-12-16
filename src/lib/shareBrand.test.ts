import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Share pictures say Poolean and poolean.net, like the videos (asked 2026-12-16).
describe("share pictures", () => {
  const src = readFileSync(new URL("./shareCard.ts", import.meta.url), "utf8")
  it("never say Intel", () => {
    expect(src.match(/intel/gi) ?? []).toEqual([])
  })
})
