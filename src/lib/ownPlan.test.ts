import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import { addCalls, CALLS, callsFor, recordWords, standing, toggleCall, type OwnCalls } from "@/lib/ownPlan"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"
const nights = ["2026-07-29", "2026-08-10", "2026-08-16"]

it("two calls at most, and never both sides of one shot", () => {
  expect(toggleCall(["take:three"], "leave:three")).toEqual(["leave:three"])
  expect(toggleCall(["take:three", "press"], "clock")).toEqual(["take:three", "press"])
  expect(toggleCall(["take:three", "press"], "leave:three")).toEqual(["press", "leave:three"])
  expect(toggleCall(["press"], "press")).toEqual([])
  expect(new Set(CALLS.map((c) => c.id)).size).toBe(CALLS.length)
})

it("a call is locked until the next filmed night, and a skip counts as one", () => {
  let all: OwnCalls = addCalls({}, "ben", "zach", "2026-08-12", ["press"], nights.slice(0, 2))
  all = addCalls(all, "ben", "zach", "2026-08-14", ["clock"], nights.slice(0, 2))
  all = addCalls(all, "ben", "adam", "2026-08-15", [], nights.slice(0, 2))
  expect(standing(all, "ben", "zach", nights.slice(0, 2))?.calls).toEqual(["press"])
  expect([...callsFor(all, "ben", "2026-08-16", nights)]).toEqual([["zach", ["press"]]])
  expect(callsFor(all, "ben", "2026-08-10", nights).size).toBe(0)
  expect(standing(all, "ben", "zach", nights)).toBeNull() // filmed since, so it asks again
  all = addCalls(all, "ben", "zach", "2026-08-20", ["clock"], nights)
  expect(standing(all, "ben", "zach", nights)?.calls).toEqual(["clock"])
  expect([...callsFor(all, "ben", "2026-08-16", nights)]).toEqual([["zach", ["press"]]])
})

it.skipIf(!existsSync(FILE))("the app's own line, called by you, gets the app's own answer", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  ;(await import("@/lib/pronouns")).setPronouns(state.players)
  const { callChecks, callRecord, planCheck } = await import("@/lib/planCheck"), { nightsOf } = await import("@/lib/nightReport")
  let same = 0, told = 0
  for (const p of state.players) for (const d of nightsOf(state, p.id)) for (const row of planCheck(state, p.id, d)) {
    const [mine] = callChecks(state, p.id, d, new Map([[row.them, [row.id]]]))
    expect(mine.agreed).toBe(true)
    expect({ text: mine.check?.text, worked: mine.check?.worked }).toEqual({ text: row.text, worked: row.worked })
    expect(planCheck(state, p.id, d, undefined, new Set([`${row.them}|${row.id}`])).some((r) => r.them === row.them && r.id === row.id)).toBe(false)
    same++
  }
  expect(same).toBeGreaterThan(10)
  for (const p of state.players) for (const d of nightsOf(state, p.id)) {
    const calls = new Map(state.players.filter((q) => q.id !== p.id).map((q) => [q.id, CALLS.map((c) => c.id)]))
    for (const c of callChecks(state, p.id, d, calls)) if (c.check) { told++; expect(c.say + c.check.text).not.toMatch(/[—!]|undefined|NaN|\bthem\b|\btheir\b|\bthey\b/) }
    const r = callRecord(state, p.id, [{ date: d, calls }])
    expect(r.you[0]).toBeLessThanOrEqual(r.you[1])
    expect(r.app[1]).toBeLessThanOrEqual(r.you[1]) // every line of the app's is one of the calls
  }
  expect(told).toBeGreaterThan(50)
  expect(recordWords({ you: [0, 0], app: [2, 3] })).toBe("")
  expect(recordWords({ you: [3, 5], app: [4, 6] })).toBe("Reading players so far: you 3 of 5, the app 4 of 6.")
})
