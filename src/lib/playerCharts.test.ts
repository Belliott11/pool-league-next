import fs from "node:fs"
import { expect, test, vi } from "vitest"
import type { PooleanState } from "./types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { faced, gameLog, ownHeaves, pairs, setUpBy, shotKinds } = await import("./playerCharts")

const shot = (id: string, scorerId: string, over: object = {}) => ({ id, scorerId, points: 2, made: false, ...over })
const game = (over: object) => ({ id: "g", date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], stats: [], winner: "A", scoringEvents: [], ...over })
const league = (...games: object[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id })), games: games.map(game), masterVideos: [] }) as unknown as PooleanState

test("a player's shots by kind, by opponent, by contest and by passer", () => {
  const s = league({
    scoringEvents: [
      shot("1", "a", { shotType: "drive", passerId: "none", made: true, defenderIds: ["b", "d"], contestLevel: "heavy" }),
      shot("2", "a", { shotType: "drive", passerId: "none", contestLevel: "none" }),
      shot("3", "a", { shotType: "deepHeave", points: 3, made: true, passerId: "c", assistId: "c", defenderIds: ["b"], contestLevel: "light" }),
      shot("4", "b", { shotType: "drive", made: true, defenderIds: ["a"], contestLevel: "beat" }),
      shot("5", "a", { points: 1, made: true }),
    ],
  })
  const drive = shotKinds(s, "a").find((r) => r.kind === "drive")!
  expect(drive).toMatchObject({ shots: 2, made: 1, points: 2, share: 2 / 3 })
  expect(drive.league).toBeCloseTo(4 / 3)
  expect(pairs(s, "a", "scorer").map((r) => [r.id, r.made, r.shots])).toEqual([["b", 2, 2], ["d", 1, 1], [null, 0, 1]])
  expect(pairs(s, "a", "defender").map((r) => [r.id, r.made, r.shots, r.points])).toEqual([["b", 1, 1, 2]])
  expect(faced(s, "a")).toEqual([1, 0, 1, 0, 1])
  expect(faced(s, null)).toEqual([1, 0, 1, 1, 1])
  expect(setUpBy(s, "a")).toMatchObject({ makes: 2, share: 0.5, league: 1 / 3, rows: [{ id: "c", makes: 1 }, { id: null, makes: 1 }] })
  expect(setUpBy(s, "c")).toBeNull()
  expect(ownHeaves(s, "a")).toEqual({ own: 2, heaves: 0 })
})

test("the game log is newest first, and an unfilmed or stopped game is never the best or the rough one", () => {
  const two = (id: string) => [shot(`${id}1`, "a", { made: true }), shot(`${id}2`, "a", { made: true })]
  const s = league(
    { id: "old", date: "2031-07-01", scoringEvents: two("o"), stats: [{ playerId: "a", pts: 4, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 }] },
    { id: "bare", date: "2031-07-03" },
    { id: "new", date: "2031-07-02", scoringEvents: [shot("n1", "a")] },
    { id: "cut", date: "2031-07-02", stoppedEarly: true, scoringEvents: [shot("c1", "a")] },
  )
  const log = gameLog(s, "a")
  expect(log[0].game.id).toBe("bare")
  expect(log.at(-1)!.game.id).toBe("old")
  expect(Object.fromEntries(log.map((r) => [r.game.id, r.tag]))).toEqual({ bare: null, new: "rough", cut: null, old: "best" })
})

test("every drawn panel is a panel the page still lists", async () => {
  const { PLAYER_PANELS } = await import("./legacy-core")
  const { PLAYER_DROP } = await import("./panelGroups")
  const titles = (PLAYER_PANELS as { title: string }[]).map((p) => p.title).filter((t) => !PLAYER_DROP.has(t))
  const src = fs.readFileSync(new URL("../components/PlayerCharts.tsx", import.meta.url), "utf8")
  const drawn = [...src.slice(src.indexOf("export const DRAWN")).matchAll(/^ {2}"([^"]+)": \{/gm)].map((m) => m[1])
  expect(drawn).toHaveLength(13)
  for (const t of drawn) expect(titles).toContain(t)
})

const live = new URL("../../public/test-data.json", import.meta.url)
test.skipIf(!fs.existsSync(live))("live data: every chart holds the numbers of the table it replaced", async () => {
  const { syncLegacy } = await import("./legacy")
  const { DEFAULT_TOGGLES } = await import("./toggles")
  const { setPaceGames } = await import("./per")
  const core = (await import("./legacy-core")) as unknown as Record<string, (id?: string) => never>
  const state = JSON.parse(fs.readFileSync(live, "utf8")) as PooleanState
  setPaceGames(state.games)
  syncLegacy(state, DEFAULT_TOGGLES)
  const types = core.computeShotTypeStats() as { rows: { player: { id: string }; fga: number; avgResistance: number | null; types: Record<string, { a: number; m: number; pts: number }> }[] }
  let n = 0
  for (const r of types.rows) {
    n++
    const kinds = shotKinds(state, r.player.id)
    expect(kinds.reduce((a, k) => a + k.shots, 0)).toBe(r.fga)
    const old = Object.values(r.types).filter((t) => t.a).map((t) => `${t.m}/${t.a}/${t.pts}`).sort()
    expect(kinds.filter((k) => k.kind !== "other").map((k) => `${k.made}/${k.shots}/${k.points}`).sort()).toEqual(old)
    if (r.avgResistance !== null) {
      const [heavy, medium, light, beat, none] = faced(state, r.player.id)
      expect((heavy * 3 + medium * 2 + light) / (heavy + medium + light + beat + none)).toBeCloseTo(r.avgResistance)
    }
  }
  expect(n).toBeGreaterThan(5)
  for (const p of state.players) {
    // The old table counted free throws as shots with no defender on them; the chart leaves them out.
    const free = state.games.flatMap((g) => g.scoringEvents).filter((e) => e.scorerId === p.id && e.points === 1 && !e.defenderIds?.length)
    const s = (core.headToHeadAsScorer(p.id) as { defenderId: string | null; fgm: number; fga: number }[]).map((r) => (r.defenderId ? r : { ...r, fgm: r.fgm - free.filter((e) => e.made !== false).length, fga: r.fga - free.length })).filter((r) => r.fga).map((r) => `${r.defenderId} ${r.fgm}/${r.fga}`).sort()
    expect(pairs(state, p.id, "scorer").map((r) => `${r.id} ${r.made}/${r.shots}`).sort()).toEqual(s)
    const d = (core.headToHeadAsDefender(p.id) as { scorerId: string; fgm: number; fga: number }[]).map((r) => `${r.scorerId} ${r.fgm}/${r.fga}`).sort()
    expect(pairs(state, p.id, "defender").map((r) => `${r.id} ${r.made}/${r.shots}`).sort()).toEqual(d)
    const a = core.computeAssistedByBreakdown(p.id) as { fgm: number; assistedFgm: number; assisters: { player: { id: string }; assists: number }[] }
    const mine = setUpBy(state, p.id)
    expect(mine?.makes ?? 0).toBe(a.fgm)
    expect((mine?.rows ?? []).filter((r) => r.id).map((r) => `${r.id} ${r.makes}`).sort()).toEqual(a.assisters.map((x) => `${x.player.id} ${x.assists}`).sort())
    expect(gameLog(state, p.id)).toHaveLength(state.games.filter((g) => [...g.teamA, ...g.teamB].includes(p.id)).length)
  }
})
