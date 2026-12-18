import { expect, it, vi } from "vitest"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const base = { stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }
// After the old site's list ends, so these are this site's own results.
const game = (id: string, date: string, winner: "A" | "B"): Game => ({ ...base, id, date, teamA: ["x"], teamB: ["y"], winner }) as unknown as Game

it("ranks by season and stat, and lists anyone short of the minimum under the line", async () => {
  const { rankBoard, boardSeasons } = await import("@/lib/rankBoard")
  const state = {
    players: [{ id: "x", name: "X" }, { id: "y", name: "Y" }],
    games: [game("a", "2027-06-01", "A"), game("b", "2027-06-01", "A"), game("c", "2027-06-08", "B"), game("d", "2028-06-01", "B"), game("e", "2028-06-02", "B")],
  } as PooleanState
  expect(boardSeasons(state).slice(0, 2)).toEqual(["2028", "2027"])
  const wins27 = rankBoard(state, "wins", "2027")
  expect(wins27.map((r) => [r.id, r.value, r.sample])).toEqual([["x", 2, "2-1"], ["y", 1, "1-2"]])
  expect(rankBoard(state, "wins", "2028")[0]).toMatchObject({ id: "y", value: 2 })
  // Win rate needs 5 games: 3 in 2027 is not enough, all time has 5.
  expect(rankBoard(state, "winPct", "2027").every((r) => !r.qualified)).toBe(true)
  const all = rankBoard(state, "winPct", "all")
  expect(all.every((r) => r.qualified)).toBe(true)
  expect(all[0]).toMatchObject({ id: "y", sample: "3-2" })
})

// Asked 2026-12-10: more and better stats to rank by.
it("ranks the shooting, passing and defense stats from the film, smaller-is-better ones ascending", async () => {
  const { rankBoard, formatStat, boardNote, STATS, STAT_GROUPS } = await import("@/lib/rankBoard")
  const shot = (id: string, scorerId: string, points: number, made: boolean, defenderIds: string[] = [], contestLevel = "medium") =>
    ({ id, scorerId, points, made, defenderIds, contestLevel, videoTime: 1 })
  const filmed = (id: string, date: string, events: ReturnType<typeof shot>[], tov: string[]) =>
    ({ ...base, id, date, teamA: ["x"], teamB: ["y"], winner: "A", scoringEvents: events,
      // Each turnover as an event (box scores are recounted from them), plus y's miss "5" ruled out of bounds, which is not a turnover.
      turnoverEvents: [...tov.map((p, i) => ({ id: `${id}t${i}`, playerId: p })), { id: `${id}oob`, playerId: "y", missEventId: "5" }],
      stats: [{ playerId: "x", pts: events.filter((e) => e.scorerId === "x" && e.made).reduce((n, e) => n + e.points, 0), oreb: 1, dreb: 0, ast: 2, stl: 0, blk: 0, tov: tov.filter((t) => t === "x").length, pf: 0 },
        { playerId: "y", pts: events.filter((e) => e.scorerId === "y" && e.made).reduce((n, e) => n + e.points, 0), oreb: 0, dreb: 1, ast: 1, stl: 1, blk: 0, tov: tov.filter((t) => t === "y").length, pf: 0 }] }) as unknown as Game
  // x: a made 3 and a made 2 on y, a missed 2. y: a made 2 on x, two misses x forced.
  const evs = [shot("1", "x", 3, true, ["y"]), shot("2", "x", 2, true, ["y"]), shot("3", "x", 2, false, ["y"]), shot("4", "y", 2, true, ["x"]), shot("5", "y", 2, false, ["x"]), shot("6", "y", 2, false, ["x"])]
  const state = { players: [{ id: "x", name: "X" }, { id: "y", name: "Y" }],
    games: [filmed("f1", "2027-06-01", evs, ["x"]), filmed("f2", "2027-06-02", evs, ["x"]), filmed("f3", "2027-06-03", evs, ["x", "y", "y"])] } as unknown as PooleanState
  const efg = rankBoard(state, "efg", "2027")
  expect(efg[0]).toMatchObject({ id: "x" })
  expect(efg[0].value).toBeCloseTo((6 + 0.5 * 3) / 9) // 6 made of 9, three of them 3s
  // Turnovers: x 3 in 3 games, y 2: smaller first.
  expect(rankBoard(state, "tovpg", "2027").map((r) => r.id)).toEqual(["y", "x"])
  // Misses out of bounds: y 3 over the 3 games, x none, so x first; and they did not count as y's turnovers above. Per normal-length game:
  // the total over how many average games those were.
  const { normalGames } = await import("@/lib/stats")
  const oob = rankBoard(state, "oobpg", "2027")
  expect(oob.map((r) => r.id)).toEqual(["x", "y"])
  expect(oob[0].value).toBe(0)
  expect(oob[1].value).toBeCloseTo(3 / normalGames(state.games))
  // Points allowed a shot guarded: x allowed 2 on 3 shots, y 5 on 3. Smaller first.
  const allowed = rankBoard(state, "allowedPerShot", "2027")
  expect(allowed.map((r) => r.id)).toEqual(["x", "y"])
  expect(allowed.every((r) => !r.qualified)).toBe(true) // 9 shots guarded, under 10
  expect(rankBoard(state, "astTov", "2027").map((r) => [r.id, r.sample])).toEqual([["x", "6 to 3"], ["y", "3 to 2"]])
  // Points over average (asked 2026-12-13): points less what the league's points a shot would make of the same shots.
  // League: 21 points on 18 shots. x scored 15 on 9 (+4.5), y 6 on 9 (-4.5).
  const over = rankBoard(state, "ptsOver", "2027")
  // Per game since 2026-12-14, per normal-length game since 2026-12-18: +4.5 and -4.5 over the average games the 3 filmed games add up to.
  const worth = normalGames(state.games)
  expect(over.map((r) => r.sample)).toEqual(["15 on 9 shots", "6 on 9 shots"])
  expect(over[0].value).toBeCloseTo(4.5 / worth)
  expect(over[1].value).toBeCloseTo(-4.5 / worth)
  expect(formatStat(STATS.find((s) => s.key === "ptsOver")!, 4.5)).toBe("+4.5")
  // 9 shots each and 3 3s for x, over the same normal-length games.
  expect(rankBoard(state, "fga", "2027").map((r) => [r.id, +(r.value * worth).toFixed(6)])).toEqual([["x", 9], ["y", 9]])
  expect(rankBoard(state, "tpm", "2027").map((r) => [r.id, +(r.value * worth).toFixed(6)])).toEqual([["x", 3], ["y", 0]])
  // Only games won and games played stay totals; everything else is a game's worth or a rate.
  expect(STATS.filter((s) => s.kind === "count").map((s) => s.key)).toEqual(["wins", "games"])
  expect(STATS.some((s) => (s.key as string) === "pts")).toBe(false)
  for (const s of STATS.filter((x) => x.kind === "rate")) expect(s.label).toMatch(/a game/)
  expect(boardNote(STATS.find((s) => s.key === "ptsOver")!)).toBe("Points less what the league's points a shot would make of the same shots. Ranked from 3+ filmed games. From filmed games, following the Filters menu. A game means a normal-length game, so long and short games count by their length.")
  expect(STAT_GROUPS).toEqual(["Winning", "Scoring", "Passing", "Rebounding", "Defense", "Advanced"])
  expect(formatStat(STATS.find((s) => s.key === "winChance")!, 9.73)).toBe("+9.7")
  expect(formatStat(STATS.find((s) => s.key === "twoWay")!, -0.44)).toBe("-0.4")
})

// Asked 2026-12-10: the leaderboard follows the Filters menu.
it("leaves uneven games out unless the filters include them", async () => {
  const { rankBoard } = await import("@/lib/rankBoard")
  const { setFilters } = await import("@/lib/filters")
  const uneven = { ...game("u", "2027-06-01", "A"), teamA: ["x", "z"] } as Game
  const state = { players: [{ id: "x", name: "X" }, { id: "y", name: "Y" }, { id: "z", name: "Z" }], games: [game("a", "2027-06-01", "B"), uneven] } as PooleanState
  setFilters({ imbalanced: false })
  expect(rankBoard(state, "wins", "2027").map((r) => [r.id, r.sample])).toEqual([["y", "1-0"]])
  setFilters({ imbalanced: true })
  expect(rankBoard(state, "wins", "2027").map((r) => [r.id, r.sample])).toEqual([["x", "1-1"], ["y", "1-1"], ["z", "1-0"]])
  setFilters({ imbalanced: false })
})
