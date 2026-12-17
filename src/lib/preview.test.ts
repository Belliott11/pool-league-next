import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

const store = new Map<string, string>()
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} })
const preview = await import("@/lib/preview")
const { saveFantasy, loadFantasy } = await import("@/lib/fantasyCloud")
const { castBet, loadBets } = await import("@/lib/betsCloud")
const { CAP, rosterCost, salaries } = await import("@/lib/fantasy")

const live = fs.existsSync("public/test-data.json") ? (JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState) : null
// A client that fails the test if anything is sent to the database.
const noCloud = new Proxy({}, { get: () => () => { throw new Error("preview reached the database") } }) as never

describe("preview of hidden features", () => {
  it("is off until switched on, and switching it off throws away what was saved in it", () => {
    expect(preview.previewOn()).toBe(false)
    preview.setPreview(true)
    expect(preview.previewOn()).toBe(true)
    preview.keepPreview({ fantasy: [{ week: "2026-12-14", voter: "ben", players: ["a", "b", "c"] }] })
    expect(preview.previewSaves().fantasy).toHaveLength(1)
    preview.setPreview(false)
    expect(preview.previewOn()).toBe(false)
    expect(preview.previewSaves().fantasy).toHaveLength(0)
  })

  it("keeps fantasy picks and bets on the phone, never sending them", async () => {
    preview.setPreview(true)
    const pick = { week: "2026-12-14", voter: "ben", players: ["adam", "evan", "zach"] }
    expect(await saveFantasy(noCloud, pick)).toBe(true)
    expect(await loadFantasy(noCloud)).toContainEqual(pick)
    const bet = { gameId: "season", kind: "future" as const, key: "mvp", voter: "ben", pick: "evan", at: "2026-12-17T00:00:00Z" }
    expect(await castBet(noCloud, bet)).toBe(true)
    expect((await loadBets(noCloud)).map((b) => b.pick)).toContain("evan")
    preview.setPreview(false)
  })

  it("routes edits to a copy on the phone while on", () => {
    preview.setPreview(true)
    const base = { players: [], games: [], ruleNotes: [] } as unknown as PooleanState
    const next = preview.previewEdit(base, (s) => ({ ...s, ruleNotes: [{ section: "x", text: "y" }] }) as unknown as PooleanState)
    expect(next.ruleNotes).toHaveLength(1)
    expect(preview.withPreview(base).ruleNotes).toHaveLength(1)
    preview.setPreview(false)
    expect(preview.withPreview(base).ruleNotes).toHaveLength(0)
  })

  it.skipIf(!live)("adds an example season-team set and example fantasy rosters under the cap from live data", () => {
    preview.setPreview(true)
    const s = preview.withPreview(live!)
    const set = s.seasonTeamSets!.at(-1)!
    if (!(live!.seasonTeamSets ?? []).some((x) => !x.to)) {
      expect(set.id).toBe(preview.EXAMPLE_SET)
      expect(set.teams).toHaveLength(4)
      expect(set.drafting).toBe(false)
      const all = set.teams.flatMap((t) => t.members)
      expect(new Set(all).size).toBe(all.length)
    }
    const ex = preview.exampleFantasy(live!)!
    const prices = new Map([...salaries(live!, ex.week)].map(([id, v]) => [id, v.salary]))
    expect(ex.picks).toHaveLength(3)
    for (const p of ex.picks) {
      expect(preview.isExampleVoter(p.voter)).toBe(true)
      expect(p.players).toHaveLength(3)
      expect(rosterCost(p.players, prices)).toBeLessThanOrEqual(CAP)
    }
    preview.setPreview(false)
  })
})
