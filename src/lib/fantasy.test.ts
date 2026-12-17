import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

// A live-scored game: each [pid, points] is a basket. Team A is a, b; team B is c, d.
const game = (id: string, date: string, baskets: [string, number][], live = false): Game => ({
  id, date, teamA: ["a", "b"], teamB: ["c", "d"], stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [],
  liveScores: baskets.map(([pid, points]) => ({ pid, points })), liveInProgress: live,
})
const players = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }))
const league = (games: Game[]): PooleanState => ({ players, games } as unknown as PooleanState)

describe("weekly fantasy", () => {
  it("runs weeks Monday to Sunday", async () => {
    const { weekOf, weekEnd } = await import("@/lib/fantasy")
    expect(weekOf("2027-06-02")).toBe("2027-05-31") // a Wednesday
    expect(weekOf("2027-05-31")).toBe("2027-05-31") // the Monday itself
    expect(weekOf("2027-06-06")).toBe("2027-05-31") // the Sunday
    expect(weekEnd("2027-05-31")).toBe("2027-06-06")
  })

  it("scores a game: 3 for a win and a point a point, wins only once the game is over", async () => {
    const { gamePoints, SCORING } = await import("@/lib/fantasy")
    const g = game("g1", "2027-06-02", [["a", 2], ["a", 3], ["c", 2]])
    expect(gamePoints(g, "a")).toBe(5 + SCORING.win)
    expect(gamePoints(g, "c")).toBe(2)
    expect(gamePoints({ ...g, liveInProgress: true }, "a")).toBe(5)
    expect(gamePoints(g, "zz")).toBe(0)
  })

  it("locks a week at its first basket, and only then", async () => {
    const { isLocked } = await import("@/lib/fantasy")
    expect(isLocked(league([]), "2027-05-31")).toBe(false)
    expect(isLocked(league([game("g1", "2027-06-02", [], true)]), "2027-05-31")).toBe(false) // live, no basket yet
    expect(isLocked(league([game("g1", "2027-06-02", [["a", 2]], true)]), "2027-05-31")).toBe(true)
    expect(isLocked(league([game("g0", "2027-05-29", [["a", 2]])]), "2027-05-31")).toBe(false) // last week's game
    expect(isLocked(league([{ ...game("t", "2027-06-02", [["a", 2]], true), test: true }]), "2027-05-31")).toBe(false)
  })

  it("prices players from games before the week, average 5,000, between the floor and the ceiling", async () => {
    const { salaries, MIN_SALARY, MAX_SALARY, AVERAGE_SALARY } = await import("@/lib/fantasy")
    const before = [1, 2, 3, 4, 5, 6].map((i) => game(`g${i}`, `2027-05-2${i}`, [["a", 3], ["a", 3], ["a", 3], ["b", 2], ["c", 2]]))
    const s = salaries(league([...before, game("later", "2027-06-02", [["d", 3], ["d", 3], ["d", 3], ["d", 3]])]), "2027-05-31")
    expect(s.get("a")!.salary).toBeGreaterThan(s.get("b")!.salary)
    expect(s.get("b")!.salary).toBeGreaterThan(s.get("d")!.salary - 1) // d's big game is this week, so it does not count yet
    for (const v of s.values()) {
      expect(v.salary % 100).toBe(0)
      expect(v.salary).toBeGreaterThanOrEqual(MIN_SALARY)
      expect(v.salary).toBeLessThanOrEqual(MAX_SALARY)
    }
    expect(salaries(league([]), "2027-05-31").get("a")!.salary).toBe(AVERAGE_SALARY)
  })

  it("adds up a week's rosters and scores a roster over the cap as nothing", async () => {
    const { weekScores, CAP } = await import("@/lib/fantasy")
    const st = league([game("g1", "2027-06-02", [["a", 2], ["b", 3], ["c", 2]]), game("g2", "2027-06-04", [["c", 3]])])
    const rows = weekScores(st, "2027-05-31", [
      { week: "2027-05-31", voter: "x", players: ["a", "b", "c"] },
      { week: "2027-05-31", voter: "y", players: ["c", "d", "a"] },
      { week: "2027-06-07", voter: "z", players: ["a", "b", "c"] }, // another week
    ])
    expect(rows.map((r) => r.voter)).toEqual(["x", "y"])
    expect(rows[0].total).toBe(5 + 3 + 3 + 2 + 3 + 3) // a 2+win, b 3+win, c 2 then 3+win
    expect(rows[1].total).toBe(8 + 3 + 5) // c 2, then 3 and the win; d the second win; a 5
    const pricey = weekScores(st, "2027-05-31", [{ week: "2027-05-31", voter: "x", players: ["a", "b", "c"] }], new Map([["a", CAP], ["b", 3000], ["c", 3000]]))
    expect(pricey[0].over).toBe(true)
    expect(pricey[0].total).toBe(0)
  })

  it("refuses a roster that is the wrong size, repeats a player, or picks yourself", async () => {
    const { rosterProblem } = await import("@/lib/fantasy")
    const sal = new Map([["a", 5000], ["b", 5000], ["c", 5000], ["d", 7500]])
    expect(rosterProblem("x", ["a", "b", "c"], sal)).toBeNull()
    expect(rosterProblem("x", ["a", "b"], sal)).toMatch(/3/)
    expect(rosterProblem("x", ["a", "a", "b"], sal)).toMatch(/twice/)
    expect(rosterProblem("a", ["a", "b", "c"], sal)).toMatch(/yourself/)
    expect(rosterProblem("x", ["a", "b", "d"], sal)).toMatch(/cap/)
  })

  it("keeps season standings: totals and weeks won, a shared win counted for each", async () => {
    const { standings } = await import("@/lib/fantasy")
    const st = league([game("g1", "2027-06-02", [["a", 2], ["c", 3]]), game("g2", "2027-06-09", [["c", 3]])])
    const rows = standings(st, [
      { week: "2027-05-31", voter: "x", players: ["a", "b", "d"] },
      { week: "2027-05-31", voter: "y", players: ["c", "b", "d"] },
      { week: "2027-06-07", voter: "x", players: ["b", "d", "a"] },
      { week: "2027-06-07", voter: "y", players: ["a", "b", "d"] },
    ], new Date("2027-06-20T12:00:00Z"))
    // Week 1 (everyone priced 5,000): B wins 3-2. x has a 2 + d's win 3 = 5; y has c 3 + 3 and d's 3 = 9. Week 2: B wins again; both have
    // only d's win, 3, a shared week. (After week 1, c costs enough that c with any two others would be over the cap.)
    const x = rows.find((r) => r.voter === "x")!
    const y = rows.find((r) => r.voter === "y")!
    expect(rows[0].voter).toBe("y")
    expect(y.total).toBe(12)
    expect(x.total).toBe(8)
    expect(y.weeksWon).toBe(2)
    expect(x.weeksWon).toBe(1)
    expect(y.weeks).toBe(2)
  })

  it.skipIf(!fs.existsSync("public/test-data.json"))("prices every player on live data", async () => {
    const { salaries, MIN_SALARY, MAX_SALARY } = await import("@/lib/fantasy")
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const s = salaries(state, "2027-05-31")
    expect(s.size).toBe(state.players.length)
    const vals = [...s.values()].map((v) => v.salary)
    expect(Math.max(...vals)).toBeGreaterThan(Math.min(...vals))
    for (const v of vals) expect(v >= MIN_SALARY && v <= MAX_SALARY).toBe(true)
  })

  it.skipIf(!fs.existsSync("public/test-data.json"))("prices players with no games here from their record and power ranking", async () => {
    const { salaries, AVERAGE_SALARY } = await import("@/lib/fantasy")
    const { realSeasonsInOrder } = await import("@/lib/real")
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const s = salaries(state, "2027-05-31")
    const pct = new Map<string, number>()
    for (const season of realSeasonsInOrder()) for (const [id, c] of Object.entries(season.cards)) pct.set(id, c.powerPct)
    // Everyone the old site knows but who has no games here: priced from that, so not all at the average.
    const known = state.players.filter((p) => s.get(p.id)!.games === 0 && pct.has(p.id))
    expect(known.length).toBeGreaterThan(1)
    for (const p of known) expect(s.get(p.id)!.basis).toBe("record")
    expect(known.some((p) => s.get(p.id)!.salary !== AVERAGE_SALARY)).toBe(true)
    // A higher power ranking costs at least as much among them, give or take the record.
    const sorted = known.sort((a, b) => pct.get(a.id)! - pct.get(b.id)!)
    expect(s.get(sorted[sorted.length - 1].id)!.salary).toBeGreaterThan(s.get(sorted[0].id)!.salary)
    // Nobody with games here is marked as priced from nothing.
    for (const [, v] of s) if (v.games > 0) expect(v.basis).toBe("games")
  })

  it("opens in season, and from the week before opening night's week", async () => {
    const { fantasyOpen } = await import("@/lib/fantasy")
    const off = (date: string) => ({ games: [], players: [], openingNight: { date } }) as unknown as PooleanState
    const now = new Date("2027-05-20T15:00:00Z") // a Thursday; its week starts May 17
    expect(fantasyOpen(off("2027-05-26"), now)).toBe(true) // next week
    expect(fantasyOpen(off("2027-06-01"), now)).toBe(false) // two weeks on
    expect(fantasyOpen(off("2027-06-01"), new Date("2027-05-24T15:00:00Z"))).toBe(true)
  })
})
