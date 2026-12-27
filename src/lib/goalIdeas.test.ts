import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { GOALS, progress } from "./goalDefs"
import { goalIdeas } from "./goalIdeas"
import { setPaceGames } from "./per"
import type { Game, PooleanState } from "./types"

const close = (id: string, scorerId: string, made: boolean) => ({ id, scorerId, points: 2, made, shotLocation: { x: 50, y: 10 } })
// Each player's close shots made and taken, and their turnovers, in each of `n` games.
const league = (rows: Record<string, { made: number; taken: number; tov: number }>, n = 4): PooleanState => {
  const ids = Object.keys(rows)
  const games = Array.from({ length: n }, (_, k) => ({
    id: `g${k}`, date: `2026-07-0${k + 1}`, teamA: ids.slice(0, 2), teamB: ids.slice(2), winner: "A",
    stats: ids.map((playerId) => ({ playerId, pts: rows[playerId].made * 2, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: rows[playerId].tov, pf: 0 })),
    scoringEvents: ids.flatMap((id) => Array.from({ length: rows[id].taken }, (_, i) => close(`${k}${id}${i}`, id, i < rows[id].made))),
    turnoverEvents: ids.flatMap((id) => Array.from({ length: rows[id].tov }, (_, i) => ({ id: `t${k}${id}${i}`, playerId: id }))),
    stealEvents: [], foulEvents: [],
  })) as unknown as Game[]
  return { players: ids.map((id) => ({ id, name: id })), games } as unknown as PooleanState
}
const state = league({ p: { made: 1, taken: 4, tov: 4 }, q: { made: 3, taken: 4, tov: 1 }, r: { made: 2, taken: 4, tov: 1 }, s: { made: 2, taken: 4, tov: 2 } })

setPaceGames(state.games) // every game here is a normal length

it("turns what the scouting report says to work on into a goal, no further than half again", () => {
  const [a] = goalIdeas(state, "p", "2027", ["Finishing close shots"], [])
  expect(a).toMatchObject({ kind: "closePct", target: 38, label: "38% on close shots", why: "Last summer: 25%. The league: 50%." })
  // Close to the league already: the league's own number.
  const near = league({ p: { made: 4, taken: 10, tov: 0 }, q: { made: 5, taken: 10, tov: 0 }, r: { made: 5, taken: 10, tov: 0 }, s: { made: 6, taken: 10, tov: 0 } })
  expect(goalIdeas(near, "p", "2027", ["Finishing at the rim"], [])[0].target).toBe(50)
})

it("aims turnovers down", () => {
  const [t] = goalIdeas(state, "p", "2027", ["Live-ball turnovers"], [])
  expect(t).toMatchObject({ kind: "tovpg", target: 2.5, label: "2.5 or fewer turnovers a game" })
})

it("skips goals already set, repeats, lines no goal measures, and anyone already past the league", () => {
  expect(goalIdeas(state, "p", "2027", ["Finishing close shots"], ["closePct"])).toEqual([])
  expect(goalIdeas(state, "p", "2027", ["Finishing at the rim", "Finishing close shots"], [])).toHaveLength(1)
  expect(goalIdeas(state, "p", "2027", ["Contesting shots", "Staying in front"], [])).toEqual([])
  expect(goalIdeas(state, "q", "2027", ["Finishing close shots", "Live-ball turnovers"], [])).toEqual([])
})

it("counts a turnover goal as met by staying under it", () => {
  const at = (target: number, player = "p") => progress(state, { goal: "tovpg", target, player, season: "2026" })
  expect(at(4)).toMatchObject({ done: true, share: 1 })
  expect(at(2)).toMatchObject({ done: false, share: 0.5 })
  expect(at(0).share).toBe(0)
})

it("the database takes every goal the picker offers", () => {
  const sql = readFileSync("supabase/goals.sql", "utf8")
  const list = /not in \(([^)]*)\)/.exec(sql)![1]
  expect([...list.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort()).toEqual(GOALS.map((g) => g.kind).sort())
})
