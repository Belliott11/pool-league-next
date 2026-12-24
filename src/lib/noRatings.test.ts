import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Ben, 2026-12-16: "don't have any 1-99 ratings". ratings.ts still holds MIN_GAMES (the bar for being ranked), but no page or card may
// show its 40 to 99 overall or skill ratings.
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : [] })

describe("no 1-99 ratings on screen", () => {
  it("no page or component reads the overall or skill ratings", () => {
    const bad = [...files("src/pages"), ...files("src/components")].filter((f) => /\bratings\(|\bATTRS\b|ATTR_LABEL|\.ovr\b/.test(readFileSync(f, "utf8")))
    expect(bad).toEqual([])
  })

  // The written reads quoted three of them until 2026-12-24.
  it("no written text quotes one", () => {
    for (const f of ["advanced-reads", "custom-headlines", "preview-reads", "clip-captions"]) {
      const text = readFileSync(`src/data/${f}.json`, "utf8")
      expect(text.match(/\b(?:an?|his|her|their) [4-9]\d [a-z ]*rating\b|[^".]*\brat(?:ing|ed)\b[^".]*\b[4-9]\d\b(?!%)[^".]*/g) ?? [], f).toEqual([])
    }
  })
})
