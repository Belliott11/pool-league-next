import { describe, expect, it } from "vitest"
import { storyline, type PreviewRow } from "@/lib/seasonPreview"

const row = (over: Partial<PreviewRow>): PreviewRow => ({ id: "a", parties: 5, record: null, crowns: 0, powerRank: null, powerPct: null, powerTied: false, awards: [], ppg: null, filmed: 0, form: null, trend: null, partner: null, ...over })
const name = (id: string) => id.toUpperCase()

describe("season preview storylines", () => {
  it("leads with awards, never a power-ranking place or nights ranked first", () => {
    expect(storyline(row({ awards: ["MVP"], crowns: 6, parties: 15, powerRank: 2, powerPct: 73, record: [12, 6] }), name)).toBe("Voted MVP last summer, and won 67% of their games.")
    expect(storyline(row({ crowns: 4, parties: 4, powerRank: 1, powerPct: 100 }), name)).toBe("4 parties last summer.")
  })
  it("uses the record, the trend, picks and goals", () => {
    expect(storyline(row({ record: [7, 12] }), name)).toBe("A 7-12 summer to turn around.")
    expect(storyline(row({ trend: 0.5 }), name, { jumpVotes: 2 })).toBe("Finished the summer on the way up, and 2 people pick them to make a jump.")
    expect(storyline(row({}), name, { goal: "a 15-point game" })).toBe("Set a goal: a 15-point game.")
  })
  it("always says something", () => {
    expect(storyline(row({ partner: { id: "b", why: "5-1 together" } }), name)).toBe("Best with B (5-1 together).")
    expect(storyline(row({}), name)).toBe("5 parties last summer.")
  })
})

import fs from "node:fs"
import { currentRealSeason } from "@/lib/real"
import reads from "@/data/preview-reads.json"
import { MIN_SEEN, previewRead, seasonPreview } from "@/lib/seasonPreview"
import type { PooleanState } from "@/lib/types"

// Hand-written preseason reads (asked 2026-12-15: "more comprehensive preseason reads for everyone", "based on all available data",
// "written by hand"), in src/data/preview-reads.json, checked against last summer's results so they cannot drift quietly.
describe("hand-written preseason reads", () => {
  const all = reads.players as Record<string, { headline: string; text: string[] }>
  it("every read has a headline and at least one paragraph, in the house style", () => {
    expect(Object.keys(all).length).toBeGreaterThanOrEqual(19)
    for (const [id, r] of Object.entries(all)) {
      expect(r.headline.length, id).toBeGreaterThan(10)
      expect(r.text.length, id).toBeGreaterThan(0)
      const words = [r.headline, ...r.text].join(" ")
      expect(words, id).not.toMatch(/—|\bworst\b|!/i)
    }
  })
  it("quotes each player's record from last summer exactly", () => {
    const cards = (currentRealSeason()?.cards ?? {}) as Record<string, { w?: number; l?: number; parties?: number }>
    expect(Object.keys(cards).length).toBeGreaterThan(10)
    for (const [id, r] of Object.entries(all)) {
      const c = cards[id]
      if (!c || !(c.w || c.l)) continue
      expect(r.text[0], id).toContain(`${c.w}-${c.l}`)
      expect(r.text[0], id).toContain(`${c.parties} ${c.parties === 1 ? "party" : "parties"}`)
    }
  })
  it("previewRead finds a read by player id, and nothing for someone with none", () => {
    expect(previewRead("ben")?.headline).toBe(all.ben.headline)
    expect(previewRead("nobody")).toBeNull()
  })
  const live = fs.existsSync("public/test-data.json")
  it.skipIf(!live)("everyone with a party or a game is in the preview, and every one of them has a read", () => {
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const rows = seasonPreview(state)
    expect(MIN_SEEN).toBe(1)
    expect(rows.length).toBeGreaterThanOrEqual(19)
    for (const r of rows) expect(previewRead(r.id), r.id).not.toBeNull()
    // Power rankings only where nothing else applies (asked 2026-12-15): a player with two or more filmed games is read from the film.
    for (const r of rows) if (r.filmed >= 2) expect([previewRead(r.id)!.headline, ...previewRead(r.id)!.text].join(" "), r.id).not.toMatch(/\branked\b|rankings/i)
  })
})
