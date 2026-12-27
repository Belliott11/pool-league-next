import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { GOALS, MAX_GOALS, goalDef, goalSeason, goalSlot, lastSeason, lastSummerWords, progress, seasonGames, type GoalKind } from "./goals"
import { setPaceGames } from "./per"
import { normalGames } from "./stats"
import { oldGames } from "./hallOfFame"
import type { Game, PooleanState } from "./types"

const g = (id: string, date: string, pts: number, threes: [number, number]): Game =>
  ({
    id, date, teamA: ["p", "q"], teamB: ["x"], winner: "A",
    stats: [{ playerId: "p", pts, oreb: 1, dreb: 0, ast: 2, stl: 0, blk: 0, tov: 0, pf: 0 }],
    scoringEvents: [
      ...Array.from({ length: threes[1] }, (_, i) => ({ id: `${id}t${i}`, scorerId: "p", points: 3, made: i < threes[0] })),
      { id: `${id}x`, scorerId: "x", points: 2, made: false },
    ],
    turnoverEvents: [], stealEvents: [], foulEvents: [],
  }) as unknown as Game
const state = { players: [], games: [g("a", "2027-06-01", 6, [2, 5]), g("b", "2027-06-08", 9, [3, 6]), g("c", "2026-07-01", 30, [10, 10])], openingNight: { date: "2027-06-01" } } as unknown as PooleanState

describe("goals", () => {
  it("counts only the season's games", () => {
    expect(goalSeason(state)).toBe("2027")
    const a = 15 / normalGames(state.games.slice(0, 2)) // 6 and 9 points, over that many normal-length games
    const p = progress(state, { goal: "ppg", target: a / 0.75, player: "p", season: "2027" })
    expect(p.value).toBeCloseTo(a)
    expect(p.share).toBeCloseTo(0.75)
    expect(p.done).toBe(false)
  })
  it("needs enough shots before a percentage counts as done", () => {
    const p = progress(state, { goal: "threePct", target: 40, player: "p", season: "2027" })
    expect(Math.round(p.value!)).toBe(45)
    expect(p.done).toBe(false)
    expect(p.text).toContain("needs 15")
  })
  it("marks a single-game goal done once reached", () => {
    expect(progress(state, { goal: "gamePts", target: 9, player: "p", season: "2027" }).done).toBe(true)
  })
})

// Ben, 2026-12-15: "Allow more than two season goal".
describe("how many goals", () => {
  it("allows five a season", () => {
    expect(MAX_GOALS).toBe(5)
  })
  it("keeps every saved slot from 1 to five and drops anything else", () => {
    expect([1, 2, 3, 4, 5].map(goalSlot)).toEqual([1, 2, 3, 4, 5])
    expect([0, 6, 2.5, "3", null].map(goalSlot)).toEqual([null, null, null, 3, null])
  })
})

// Ben, 2026-12-27: "Add more goal options".
describe("the newer goals", () => {
  // Three games for p, stored out of order: a win and two on June 8, where the live start times say which came first.
  const shot = (id: string, scorerId: string, points: number, made: boolean, more = {}) => ({ id, scorerId, points, made, ...more })
  const box = (playerId: string, o: Record<string, number>) => ({ playerId, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, ...o })
  const game = (id: string, date: string, startedAt: string, won: boolean, line: Record<string, number>, shots: object[], turnovers: object[] = []) =>
    ({ id, date, startedAt, teamA: ["p"], teamB: ["x"], winner: won ? "A" : "B", stats: [box("p", line), box("x", { pts: won ? 0 : 20 })], scoringEvents: shots, turnoverEvents: turnovers, stealEvents: [], foulEvents: [] })
  const small = {
    players: [{ id: "p", name: "P" }],
    games: [
      game("late", "2027-06-08", "2027-06-08T22:00:00Z", true, { pts: 5, oreb: 1, dreb: 3, stl: 1 }, [shot("a", "p", 2, true), shot("b", "p", 3, true), shot("c", "x", 2, false, { defenderIds: ["p"] })]),
      game("early", "2027-06-08", "2027-06-08T21:00:00Z", false, { pts: 2, oreb: 2, tov: 1, blk: 1 }, [shot("d", "p", 2, true), shot("e", "p", 2, false), shot("f", "p", 3, false)], [{ id: "t", playerId: "p" }, { id: "o", playerId: "p", missEventId: "f" }]),
      game("first", "2027-06-01", "2027-06-01T21:00:00Z", true, { pts: 6, dreb: 1 }, [shot("g", "p", 3, true), shot("h", "p", 3, true), shot("i", "x", 2, false, { defenderIds: ["p"], contestLevel: "beat" })]),
    ],
  } as unknown as PooleanState
  const at = (goal: GoalKind, target: number) => progress(small, { goal, target, player: "p", season: "2027" })

  it("puts a night's games in the order they were played", () => {
    expect(seasonGames(small, "2027").map((x) => x.id)).toEqual(["first", "early", "late"])
  })
  it("adds up the summer totals, which need no sample", () => {
    expect((["totalPts", "threes", "wins", "games", "nights", "cleanGames"] as GoalKind[]).map((k) => at(k, 1).value)).toEqual([13, 3, 2, 3, 2, 2])
    expect(at("wins", 2)).toMatchObject({ done: true, text: "2 so far" })
    expect(progress(small, { goal: "wins", target: 5, player: "nobody", season: "2027" })).toMatchObject({ value: 0, share: 0, done: false, text: "0 so far" })
  })
  it("takes the best game, and the longest run of wins", () => {
    expect((["gamePts", "gameReb", "gameThrees", "streak"] as GoalKind[]).map((k) => at(k, 9).value)).toEqual([6, 4, 2, 1])
    expect(at("gameReb", 4)).toMatchObject({ done: true, text: "best so far 4, 3 games" })
  })
  it("rates 2s, offensive boards, stops and misses out of bounds", () => {
    expect(at("twoPct", 50).value).toBeCloseTo(200 / 3)
    // Per game against each other, since the games are the same three: 3 offensive boards, 2 steals and blocks, 1 stop (beaten on the other), 1 miss out.
    const per = (k: GoalKind) => at(k, 1).value!
    expect(per("stocks") / per("orpg")).toBeCloseTo(2 / 3)
    expect(per("stopsPg") / per("orpg")).toBeCloseTo(1 / 3)
    expect(per("oobpg") / per("tovpg")).toBeCloseTo(1)
  })
  it("reads right for one, and for an eight", () => {
    const say = (k: GoalKind, t: number) => goalDef(k)!.label(t)
    expect([say("wins", 1), say("nights", 3), say("gamePts", 8), say("gameReb", 10), say("cleanGames", 1)]).toEqual(["Win 1 game", "Play 3 nights", "An 8-point game", "A 10-rebound game", "1 game without a turnover"])
  })
  it("names each goal once, with its group together in the list", () => {
    expect(new Set(GOALS.map((d) => d.name)).size).toBe(GOALS.length)
    const runs = GOALS.map((d) => d.group).filter((x, i, a) => x !== a[i - 1])
    expect(runs).toEqual([...new Set(runs)])
  })
  it("counts every result last summer, not only the filmed ones", () => {
    const none = { players: [], games: [] } as unknown as PooleanState
    const mine = oldGames().filter((x) => x.date.startsWith("2026") && [...x.a, ...x.b].includes("ben"))
    expect(mine.length).toBeGreaterThan(20)
    expect(lastSeason(none, "games", "ben", "2027")).toBe(mine.length)
    expect(lastSeason(none, "wins", "ben", "2027")).toBe(mine.filter((x) => (x.w === "A" ? x.a : x.b).includes("ben")).length)
    expect(lastSeason(none, "threes", "ben", "2027")).toBeNull()
    expect(lastSummerWords(none, "games", "ben", "2027")).toBe(`Last summer: ${mine.length}`)
    expect(lastSummerWords(small, "threes", "p", "2028")).toBe("Last summer: 3 in 3 filmed games")
  })
  it("agrees with the Leaderboard's number a game on live data", async () => {
    let live: PooleanState
    try { live = JSON.parse(readFileSync("public/test-data.json", "utf8")) } catch { return }
    const { rankBoard } = await import("./rankBoard")
    const { setFilters, defaultFilters } = await import("./filters")
    setPaceGames(live.games)
    setFilters({ ...defaultFilters(), imbalanced: true, outliers: true })
    const pairs = [["ppg", "ppg"], ["apg", "apg"], ["tovpg", "tovpg"], ["rpg", "rpg"], ["orpg", "orpg"], ["stocks", "stocks"], ["stopsPg", "stopsPg"], ["oobpg", "oobpg"], ["twoWay", "twoWay"]] as const
    for (const [goal, stat] of pairs) for (const r of rankBoard(live, stat, "2026")) expect(goalDef(goal)!.value(seasonGames(live, "2026"), r.id).value, `${goal} ${r.id}`).toBeCloseTo(r.value, 6)
  })
})
