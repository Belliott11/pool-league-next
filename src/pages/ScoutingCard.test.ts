// Ben, 2026-12-16: "cleaning up the app and site". The scouting card's sub-headings use sentence case like the rest of the site.
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"

describe("scouting card headings", () => {
  it("are in sentence case", () => {
    const src = readFileSync("src/pages/ScoutingCard.tsx", "utf8")
    for (const t of ['"Work on"', "`How to guard ${", '"Sample size"']) expect(src).toContain(t)
    for (const t of ['"Work On"', "How to Guard", '"Sample Size"', '"Him"', '"Her"', '"Them"']) expect(src).not.toContain(t)
  })
})
