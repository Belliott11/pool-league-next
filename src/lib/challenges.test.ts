import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import { CHALLENGES, challengeScore, onAlready, readChallenge, shownFor, waitingFor, type Challenge } from "@/lib/challengeCore"
import { goalDef } from "@/lib/goalDefs"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"
const c = (x: Partial<Challenge>): Challenge => ({ id: "1", season: "2026", from: "ben", to: "zach", kind: "ppg", status: "accepted", starts: "2026-01-01", at: "2026-01-01", ...x })

it("the database takes the same numbers the page offers", () => {
  const list = readFileSync("supabase/challenges.sql", "utf8").match(/p_kind, ''\) not in \(([^)]+)\)/)![1].match(/\w+/g)
  expect(list).toEqual(CHALLENGES.map((x) => x.kind))
  for (const x of CHALLENGES) expect(goalDef(x.kind), x.kind).toBeTruthy()
  for (const x of CHALLENGES) expect(/^Fewer/.test(x.what)).toBe(!!goalDef(x.kind)!.low)
})

it("who sees what, and what is already on", () => {
  const all = [c({}), c({ id: "2", status: "open", kind: "apg" }), c({ id: "3", status: "declined", kind: "rpg" }), c({ id: "4", season: "2027" })]
  expect(shownFor(all, "ben", "2026", true).map((x) => x.id)).toEqual(["1", "2"])
  expect(shownFor(all, "zach", "2026", true).map((x) => x.id)).toEqual(["2", "1"]) // the one to answer first
  expect(shownFor(all, "zach", "2026", false).map((x) => x.id)).toEqual(["1"])
  expect(shownFor(all, "adam", "2026", true)).toEqual([])
  expect(waitingFor(all, "zach", "2026").map((x) => x.id)).toEqual(["2"])
  expect(waitingFor(all, "ben", "2026")).toEqual([])
  expect(onAlready(all, "zach", "ben", "apg", "2026")).toBe(true)
  expect(onAlready(all, "zach", "ben", "rpg", "2026")).toBe(false)
  expect(readChallenge({ kind: "somethingNew" })).toBeNull()
})

it.skipIf(!existsSync(FILE))("the score is the goal's own number, from the day it was accepted", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  const name = (id: string) => id
  for (const x of CHALLENGES) {
    const s = challengeScore(state, c({ kind: x.kind }), name, "2026-09-01"), r = challengeScore(state, c({ kind: x.kind, from: "zach", to: "ben" }), name, "2026-09-01")
    expect([r.from, r.to, r.leader, r.line]).toEqual([s.to, s.from, s.leader, s.line]) // the same either way round
    expect(s.line).not.toMatch(/[—!]|undefined|NaN/)
    expect(Math.max(...s.share)).toBeLessThanOrEqual(1)
    if (s.leader) expect(s.line).toBe(`${s.leader} is ahead.`)
  }
  expect(challengeScore(state, c({}), name, "2027-01-01").line).toMatch(/won it|even/)
  const later = challengeScore(state, c({ starts: "2026-08-30" }), name, "2026-09-01")
  expect(later).toMatchObject({ from: null, to: null, leader: null, line: "Counts from your next game." })
})
