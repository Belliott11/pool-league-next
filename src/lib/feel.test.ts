// @vitest-environment node
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { FRESH_MS, MIN_SCALE, growStart, noteOrigin, takeOrigin } from "./feel"

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8")

describe("cards grow into the page they open (feel pass, 2026-12-16)", () => {
  it("keeps a tapped card's place for a moment, once", () => {
    noteOrigin({ x: 16, y: 300, w: 358, h: 90 }, 1000)
    expect(takeOrigin(1300)).toEqual({ x: 16, y: 300, w: 358, h: 90 })
    expect(takeOrigin(1300)).toBeNull()
    noteOrigin({ x: 16, y: 300, w: 358, h: 90 }, 1000)
    expect(takeOrigin(1000 + FRESH_MS + 1)).toBeNull()
  })

  it("starts the page over the card, scaled to its width, never a speck", () => {
    expect(growStart({ x: 16, y: 300, w: 358, h: 90 }, { w: 390, h: 844 })).toEqual({ dx: 16 + 179 - 195, dy: 300 + 45 - 422, scale: 358 / 390 })
    expect(growStart({ x: 0, y: 0, w: 40, h: 40 }, { w: 390, h: 844 })?.scale).toBe(MIN_SCALE)
    expect(growStart({ x: NaN, y: 0, w: 40, h: 40 }, { w: 390, h: 844 })).toBeNull()
  })

  it("is wired: game cards, Explore tiles and night links carry data-grow, App grows the page on a new view", () => {
    expect(read("src/pages/games/GameLog.tsx")).toMatch(/data-grow/)
    expect(read("src/pages/Games.tsx")).toMatch(/data-grow/)
    expect(read("src/App.tsx")).toMatch(/growPage\(/)
    expect(read("src/App.tsx")).toMatch(/installGrow\(/)
  })
})

describe("pulse to confirm and the spotlight", () => {
  it("answers pulse where they land: Pick'em, RSVP, goals and predictions", () => {
    for (const f of ["src/pages/games/PickEm.tsx", "src/pages/games/OffseasonHub.tsx", "src/components/SummerGoals.tsx", "src/pages/games/Predictions.tsx"]) {
      expect(read(f), f).toMatch(/pulse\(/)
    }
  })
  it("the screen dims around your newest night's grade the first time, and around your award", () => {
    expect(read("src/components/NightReport.tsx")).toMatch(/spotlight\(/)
    expect(read("src/pages/games/AwardVote.tsx")).toMatch(/spotlight\(/)
  })
  it("all of it stands still with reduced motion", () => {
    const src = read("src/lib/feel.ts")
    expect(src.match(/prefers-reduced-motion/g)?.length ?? 0).toBeGreaterThanOrEqual(1)
    expect(src).toMatch(/function still\(/)
  })
})
