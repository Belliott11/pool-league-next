import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { beatGrid, bestAndWorst, versusKey } from "@/lib/beatGrid"
import { pairRecord } from "@/lib/headToHead"
import { nightLineWords, nightTeams } from "@/lib/nightTeams"
import type { RealGame } from "@/lib/real"
import { shotSheet } from "@/lib/shotSheet"
import { tugOfWar, tugWords } from "@/lib/tugOfWar"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Four charts added on 2026-12-31: who beats whom, tug of war, how the teams moved through a night, everyone's shots side by side.

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const live = "public/test-data.json"
const league = (): PooleanState => { const j = JSON.parse(fs.readFileSync(live, "utf8")); return j.data ?? j }
const people = (...ids: string[]) => ids.map((id) => ({ id, name: id })) as unknown as PooleanState["players"]
const state = (ids: string[], games: Game[] = []) => ({ players: people(...ids), games }) as unknown as PooleanState
const old = (date: string, list: [string, string, "A" | "B"][]): RealGame[] => list.map(([a, b, w], n) => ({ date, n, a: a.split(""), b: b.split(""), w }) as unknown as RealGame)

test("who beats whom: both halves mirror each other, and the biggest edge is named", () => {
  const g = beatGrid(state(["a", "b", "c", "d"]), old("2031-07-01", [["ab", "cd", "A"], ["ab", "cd", "A"], ["ab", "cd", "A"], ["ab", "cd", "A"], ["ac", "bd", "A"], ["ac", "bd", "A"], ["ac", "bd", "B"], ["ad", "bc", "A"]]))
  expect(g.ids).toEqual(["a", "b", "c", "d"])
  expect(g.cells.get(versusKey("a", "d"))).toMatchObject({ w: 6, l: 1 })
  for (const x of g.ids) for (const y of g.ids) if (x !== y) { const p = g.cells.get(versusKey(x, y))!, q = g.cells.get(versusKey(y, x))!; expect([p.w, p.l]).toEqual([q.l, q.w]); expect(p.rate + q.rate).toBeCloseTo(1) }
  expect(g.edge).toMatchObject({ id: "a", over: "c" })
  expect(bestAndWorst(g, "a")).toEqual({ beats: "c", losesTo: null })
  expect(bestAndWorst(g, "d").losesTo).toBe("a")
})

test("tug of war: the lead game by game, when it was taken for good, and the words", () => {
  const t = tugOfWar(state([]), "a", "b", old("2031-07-01", [["a", "b", "B"], ["a", "b", "A"], ["ab", "cd", "A"], ["ac", "bd", "A"], ["b", "a", "B"], ["a", "b", "A"]]))!
  expect(t.steps.map((s) => s.lead)).toEqual([-1, 0, 1, 2, 3])
  expect(t).toMatchObject({ w: [4, 1], since: 3, changes: 1, streak: { a: true, n: 4 } })
  expect(tugWords(t, "Al", "Bo")).toBe("Al leads 4-1, in front for good from game 3 of 5. The lead changed hands once. Longest run: Al, 4 in a row.")
  const level = tugOfWar(state([]), "a", "b", old("2031-07-01", [["a", "b", "A"], ["a", "b", "B"], ["a", "b", "B"], ["a", "b", "A"]]))!
  expect(tugWords(level, "Al", "Bo")).toBe("Level at 2-2 after 4 games. The lead changed hands once.")
  expect(tugWords(tugOfWar(state([]), "a", "b", old("2031-07-01", [["a", "b", "B"], ["a", "b", "B"], ["a", "b", "A"]]))!, "Al", "Bo")).toBe("Bo leads 2-1, in front from the first game.")
  expect(tugOfWar(state([]), "a", "b", old("2031-07-01", [["a", "b", "A"], ["a", "b", "B"]]))).toBeNull()
})

let n = 0
const shot = (scorerId: string, points: 2 | 3, x: number, y: number, made = true) => ({ id: `s${n++}`, scorerId, points, made, shotLocation: { x, y } }) as ScoringEvent
const game = (id: string, a: string, b: string, scoringEvents: ScoringEvent[]) => ({ id, date: "2031-07-01", teamA: a.split(""), teamB: b.split(""), foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents, stats: [...a, ...b].map((playerId) => ({ playerId, pts: scoringEvents.reduce((s, e) => s + (e.made && e.scorerId === playerId ? e.points : 0), 0) })), winner: "A" }) as unknown as Game

test("teams through a night: the fewest people move, everyone's record adds up, and a filmed game keeps its score", () => {
  const film = game("g2", "cd", "ab", [shot("c", 2, 50, 10), shot("a", 3, 50, 80)])
  const t = nightTeams(state(["a", "b", "c", "d", "e"], [film]), "2031-07-01", old("2031-07-01", [["ab", "cd", "A"], ["cd", "ab", "B"], ["cb", "ad", "A"], ["ae", "bc", "B"]]))!
  expect(t.games.slice(0, 2).map((c) => [...c.top].sort().join(""))).toEqual(["ab", "ab"]) // named the other way round in the list, but nobody moved
  expect(t.games[0]).toMatchObject({ won: "top", gameId: "g2", score: [3, 2] })
  expect([t.rows, t.split, t.lineups]).toEqual([4, 2, 3])
  for (const [i, c] of t.games.entries()) expect(t.lines.map((l) => l.at[i]).filter((r) => r !== null).sort()).toEqual([0, 1, 2, 3].slice(0, c.top.length + c.bottom.length))
  expect(t.lines.find((l) => l.id === "b")).toMatchObject({ w: 4, l: 0, mates: 2 })
  const e = t.lines.find((l) => l.id === "e")!
  expect(e.at.slice(0, 3)).toEqual([null, null, null])
  expect(nightLineWords(e, 4)).toBe("0-1, playing 1 of the 4 games, with 1 different teammate.")
  expect(nightTeams(state([]), "2031-07-01", [])).toBeNull()
})

test("everyone's shots: spots only, most shots first, too few left out", () => {
  const s = shotSheet(state(["a", "b", "c", "d"], [game("g", "ac", "bd", [shot("a", 2, 50, 10), shot("a", 2, 50, 12, false), shot("a", 3, 10, 80), shot("a", 3, 90, 80, false), shot("b", 2, 50, 10), shot("b", 2, 50, 10), shot("b", 3, 50, 80), shot("c", 2, 50, 10)])]))
  expect(s.map((p) => [p.id, p.shots.length, p.made, p.points, p.most, p.threes])).toEqual([["a", 4, 2, 5, "close", 0.5], ["b", 3, 3, 7, "close", 1 / 3]])
})

test("a new season's game counts in a pair's record", () => {
  const [w, l] = pairRecord("ben", "zach").vs
  const g = game("new", "", "", [])
  const s = state(["ben", "zach"], [{ ...g, teamA: ["ben"], teamB: ["zach"], stats: [{ playerId: "ben", pts: 2 }, { playerId: "zach", pts: 0 }], scoringEvents: [shot("ben", 2, 50, 10)] } as Game])
  expect(pairRecord("ben", "zach", s).vs).toEqual([w + 1, l])
  expect(tugOfWar(s, "ben", "zach")!.w).toEqual([w + 1, l])
})

test.skipIf(!fs.existsSync(live))("on the live league every chart agrees with Settle it and the night's results", () => {
  const s = league()
  const g = beatGrid(s)
  for (const x of g.ids) for (const y of g.ids) {
    if (x === y) continue
    const vs = pairRecord(x, y, s).vs, c = g.cells.get(versusKey(x, y)), t = tugOfWar(s, x, y)
    expect([c?.w ?? 0, c?.l ?? 0]).toEqual(vs)
    if (t) expect(t.w).toEqual(vs)
  }
  const aug = nightTeams(s, "2026-08-10")!
  expect(aug.games).toHaveLength(13)
  expect(aug.games.filter((c) => c.gameId).length).toBe(s.games.filter((x) => x.date === "2026-08-10").length)
  if (process.env.SAY) {
    console.log(g.ids.map((x) => `${x}: ${g.ids.map((y) => { const c = g.cells.get(versusKey(x, y)); return c ? `${y} ${c.w}-${c.l}` : "" }).join(" ")}`).join("\n"), JSON.stringify(g.edge))
    for (const [a, b] of [["ben", "zach"], ["ben", "adam"], ["adam", "reilly"], ["ben", "viraj"], ["alex", "zach"]]) console.log(a, b, tugWords(tugOfWar(s, a, b)!, a, b))
    for (const d of ["2026-07-29", "2026-08-10", "2026-08-16"]) { const t = nightTeams(s, d); console.log(d, t?.games.length, t?.lineups, t?.games.map((c) => `${c.top}/${c.bottom} ${c.won} ${c.gameId ? "film" : ""} ${c.score}`).join("\n")) }
    console.log(shotSheet(s).map((p) => `${p.id} ${p.made}/${p.shots.length} ${p.points} ${p.most} ${p.threes.toFixed(2)}`).join("; "))
  }
})
