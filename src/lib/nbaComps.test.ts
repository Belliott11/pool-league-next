import { describe, expect, it } from "vitest"
import fs from "node:fs"
import { nbaComps, NBA } from "./nbaComps"
import type { Metrics } from "./scouting"
import profiles from "@/data/nba-profiles.json"

const m = (id: string, o: Partial<Metrics>): Metrics => ({
  id, games: 5, shots: 30, pts: 4, reb: 2, ast: 1, stl: 0.5, blk: 0.2, liveTov: 1, fg: 0.45, rimFg: null, lineFg: null, deepFg: null,
  rimShare: 0.3, lineShare: 0.2, deepShare: 0.05, beatRate: null, oppFg: null, fgNoBeat: 0.45, beatShare: 0.1, ...o,
})

describe("nbaComps", () => {
  const all = [
    m("shooter", { lineShare: 0.6, deepShare: 0.2, rimShare: 0.05, pts: 7, fgNoBeat: 0.55 }),
    m("passer", { ast: 3.5, pts: 2, lineShare: 0.1, deepShare: 0 }),
    m("big", { reb: 6, rimShare: 0.8, lineShare: 0, deepShare: 0 }),
    m("mid", {}),
    m("mid2", { pts: 4.2 }),
  ]
  const c = nbaComps(all)
  it("matches styles and says why", () => {
    expect(c.get("shooter")?.why).toContain("lives behind the line")
    expect(c.get("passer")?.why).toContain("sets everyone up")
    expect(c.get("big")?.why).toMatch(/glass|rim/)
  })
  it("gives no two strong styles the same name", () => {
    const names = ["shooter", "passer", "big"].map((id) => c.get(id)?.name)
    expect(new Set(names).size).toBe(3)
  })
  it("needs enough games and shots", () => {
    expect(nbaComps(all.map((x) => ({ ...x, games: 2 }))).size).toBe(0)
  })

  // Ben, 2026-12-14: "more accurate nba profiles not necessarily based on good players".
  describe("players who are not stars", () => {
    const league = [
      m("chucker", { lineShare: 0.45, deepShare: 0.1, rimShare: 0.1, ast: 0.3, fgNoBeat: 0.15, oppFg: 0.45 }),
      m("stopper", { pts: 1.5, stl: 1.5, blk: 0.8, oppFg: 0.15, ast: 1, fgNoBeat: 0.4, beatShare: 0.02 }),
      m("shooter", { lineShare: 0.6, deepShare: 0.2, rimShare: 0.05, pts: 7, fgNoBeat: 0.55, oppFg: 0.3 }),
      m("passer", { ast: 3.5, pts: 2, lineShare: 0.1, deepShare: 0, oppFg: 0.3 }),
      m("big", { reb: 6, rimShare: 0.8, lineShare: 0, deepShare: 0, oppFg: 0.3 }),
      m("mid", { oppFg: 0.3 }),
    ]
    const c = nbaComps(league)
    it("a shooter who misses a lot and rarely passes still gets a close match", () => {
      expect(c.get("chucker")?.match).toBeGreaterThanOrEqual(0.6)
    })
    it("a low-scoring defender gets a defender, said plainly", () => {
      expect(c.get("stopper")?.why).toContain("makes every shot hard")
      expect(c.get("stopper")?.match).toBeGreaterThanOrEqual(0.6)
    })
    it("names what a player does not do when that is the match", () => {
      expect(c.get("chucker")?.why).toMatch(/ and (rarely|takes the hard|lets others|leaves|saves|stays away|scores off)/)
    })
    it("the pool is everyone who plays a real part now, not only stars", () => {
      expect(NBA.length).toBeGreaterThanOrEqual(200)
      expect(NBA.filter((n) => (n.p.scoring ?? 0) < 0).length).toBeGreaterThanOrEqual(NBA.length / 3)
    })
  })
  // Ben, 2026-12-14: "could you do it off of stats?" The profiles come from real stats, so known styles should read as themselves.
  describe("profiles from real stats", () => {
    const by = (name: string) => NBA.find((n) => n.name === name)?.p ?? {}
    it("every profile has all eight traits and the years it covers", () => {
      for (const n of NBA) {
        expect(Object.keys(n.p).length, n.name).toBe(8)
        expect(n.years, n.name).toMatch(/^\d{4}-\d{2}$/)
      }
    })
    it("known styles read as themselves", () => {
      expect(by("Sam Hauser").range).toBeGreaterThan(0.6)
      expect(by("Sam Hauser").creation).toBeLessThan(0)
      expect(by("Rudy Gobert").rim).toBeGreaterThan(0.6)
      expect(by("Rudy Gobert").rebounding).toBeGreaterThan(0.6)
      expect(by("Rudy Gobert").range).toBeLessThan(-0.3)
      expect(by("Trae Young").passing).toBeGreaterThan(0.6)
      expect(by("Victor Wembanyama").defense).toBeGreaterThan(0.6)
      expect(by("Kris Dunn").scoring).toBeLessThan(-0.3)
    })
    it("only players who are playing now", () => {
      expect(profiles.source).toMatch(/players who have played in \d{4}-\d{2}$/)
      for (const gone of ["Kobe Bryant", "Steve Nash", "Ben Wallace"]) expect(NBA.some((n) => n.name === gone), gone).toBe(false)
    })
  })
  const live = "public/test-data.json"
  it.skipIf(!fs.existsSync(live))("everyone with enough film gets a close match on live data", async () => {
    const store: Record<string, string> = {}
    ;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: () => {} }
    const state = JSON.parse(fs.readFileSync(live, "utf8"))
    ;(await import("./per")).setPaceGames(state.games)
    ;(await import("./legacy")).syncLegacy(state, (await import("./toggles")).DEFAULT_TOGGLES)
    const L = await import("./legacy-core")
    const ms = (await import("./scouting")).metricsFor(state, L.computeLeaderboard())
    const got = nbaComps(ms)
    const eligible = ms.filter((x) => x.games >= 3 && x.shots >= 15)
    for (const e of eligible) expect(got.get(e.id)?.match ?? 0, e.id).toBeGreaterThanOrEqual(0.55)
  })
})
