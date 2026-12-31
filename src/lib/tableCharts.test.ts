import fs from "node:fs"
import { expect, test, vi } from "vitest"
import type { PooleanState } from "./types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { boards, company, contests, contestWords, missesOut, selfMade, shotMaking, ticksIn } = await import("./tableCharts")

const shot = (id: string, scorerId: string, over: object = {}) => ({ id, scorerId, points: 2, made: false, passerId: "none", ...over })
const game = (over: object) => ({ id: "g", date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], stats: [], winner: "A", scoringEvents: [], ...over })
const league = (g: object) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id })), games: [game(g)], masterVideos: [] }) as unknown as PooleanState

test("a split counts each part, and the league's row adds everyone up", () => {
  const s = league({
    scoringEvents: [shot("1", "a", { turnoverEventId: "t9" }), shot("2", "a", { defenderIds: ["b"], contestLevel: "heavy" }), shot("3", "a", { made: true, passerId: "c", defenderIds: ["b", "d"], contestLevel: "beat" }), shot("4", "b", { made: true, points: 3 })],
    turnoverEvents: [{ id: "t1", playerId: "a", turnoverType: "badPass" }, { id: "t2", playerId: "a", turnoverType: "stripped" }, { id: "t9", playerId: "a", missEventId: "1" }],
  })
  expect(missesOut(s).map((r) => [r.id, r.parts])).toEqual([[null, [1, 1]], ["a", [1, 1]]])
  expect(contests(s).map((r) => [r.id, r.parts, r.share])).toEqual([[null, [1, 0, 0, 2], 1 / 3], ["b", [1, 0, 0, 1], 0.5], ["d", [0, 0, 0, 1], 0]])
  const self = selfMade(s)
  // Two shots of their own and a bad pass, one shot off a pass; a strip and a miss out of bounds are not a lost try.
  expect(self.find((r) => r.id === "a")).toMatchObject({ parts: [2, 1, 1], points: 0, each: 0 })
  expect(self.find((r) => r.id === "b")).toMatchObject({ parts: [1, 0, 0], points: 3, each: 3 })
  expect(self[0]).toMatchObject({ id: null, points: 3, each: 0.75 })
})

test("contests read as words, and a scale keeps a few whole marks", () => {
  expect(contestWords([10, 4, 0, 2])).toBe("10 heavy, 4 medium, beaten twice.")
  expect(contestWords([0, 0, 0, 1])).toBe("Beaten once.")
  expect(ticksIn(-0.9, 1.9)).toEqual([0, 1])
  expect(ticksIn(-3.4, 4.2)).toEqual([-2, 0, 2, 4])
})

test("the seven tables are gone from the Stats page, and each chart can be jumped to", async () => {
  const { LEADERBOARD_DROP } = await import("./panelGroups")
  const page = fs.readFileSync(new URL("../pages/Leaderboard.tsx", import.meta.url), "utf8")
  const charts = fs.readFileSync(new URL("../components/TableCharts.tsx", import.meta.url), "utf8")
  for (const t of ["Shot-Making Added (xPTS)", "Out-of-Bounds Misses", "Self-Creation Full Accounting", "TOV Recomputed", "Contest Level & Defensive Engagement", "Opportunity-Adjusted Rebounding", "Teammate Context"]) expect(LEADERBOARD_DROP.has(t)).toBe(true)
  const titles = [...charts.matchAll(/<Frame title="([^"]+)"/g)].map((m) => m[1])
  expect(titles).toHaveLength(6)
  for (const t of titles) expect(page).toContain(`{ title: "${t}", group:`)
})

const live = new URL("../../public/test-data.json", import.meta.url)
test.skipIf(!fs.existsSync(live))("live data: every chart holds the numbers of the table it replaced", async () => {
  const { syncLegacy } = await import("./legacy")
  const { DEFAULT_TOGGLES } = await import("./toggles")
  const core = (await import("./legacy-core")) as unknown as Record<string, () => never[]>
  const state = JSON.parse(fs.readFileSync(live, "utf8")) as PooleanState
  const { setPaceGames } = await import("./per")
  setPaceGames(state.games)
  syncLegacy(state, DEFAULT_TOGGLES)
  type P = { player: { id: string } }
  const by = <T extends { id: string | null }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]))
  const out = by(missesOut(state)), con = by(contests(state)), self = by(selfMade(state)), make = by(shotMaking(state)), reb = by(boards(state))
  let n = 0
  for (const r of core.computeOutOfBoundsStats() as (P & { misses: number; oob: number })[]) { n++; // A missed free throw is not a shot that can go out, so the chart leaves it out where the table counted it.
    const free = state.games.flatMap((g) => g.scoringEvents).filter((e) => e.scorerId === r.player.id && e.points === 1 && e.made === false).length
    expect(out.get(r.player.id)!.parts).toEqual([r.oob, r.misses - r.oob - free]) }
  for (const r of core.computeContestEngagementRows() as (P & { dist: { counts: Record<string, number> } })[]) { n++; const c = r.dist.counts; expect(con.get(r.player.id)!.parts).toEqual([c.heavy, c.medium, c.light, c.beat]) }
  for (const r of core.computeSelfCreationFullRows() as (P & { full: { selfCreatedFga: number; selfCreatedTov: number; ptsPerPossession: number } })[]) { n++; const x = self.get(r.player.id)!; expect(x.parts.slice(0, 2)).toEqual([r.full.selfCreatedFga, r.full.selfCreatedTov]); expect(x.each).toBeCloseTo(r.full.ptsPerPossession) }
  for (const r of core.computeShotMakingAddedRows() as (P & { sma: { attempts: number; added: number } })[]) { n++; const x = make.get(r.player.id)!; expect(x.shots).toBe(r.sma.attempts); expect(x.added).toBeCloseTo(r.sma.added) }
  for (const r of core.computeOppAdjReboundRows() as (P & { adj: { totalReb: number; opportunities: number } })[]) { n++; const x = reb.get(r.player.id)!; expect([x.won, x.chances]).toEqual([r.adj.totalReb, r.adj.opportunities]) }
  expect(n).toBeGreaterThan(35)
  // Rebounds against an even share come out even over the league.
  const over = boards(state).reduce((a, r) => a + (r.rate - r.even) * r.chances, 0)
  expect(Math.abs(over)).toBeLessThan(1e-6)
  // The turnover share now sits on How the ball gets lost.
  const { turnoverKinds } = await import("./turnoverKinds")
  const kinds = by(turnoverKinds(state).rows)
  for (const r of core.computeTovRecomputedRows() as (P & { tovPct: number })[]) { n++; expect(Math.round(kinds.get(r.player.id)!.rate * 100)).toBe(r.tovPct) }
  const c = company(state)
  expect(c.rows).toHaveLength(core.computeTeammateContext().length)
  expect(c.rows[0].mates).toBeLessThan(c.rows.at(-1)!.mates)
})
