import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import { addPick, askAgain, FOCUSES, focusFrom, focusNight, focusOn, type Pick } from "@/lib/focus"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

it("stays on until it is changed, and asks after each night", () => {
  let p: Pick[] = addPick([], "three", "2026-08-01")
  p = addPick(p, "close", "2026-08-12")
  p = addPick(p, "tov", "2026-08-12") // changed their mind the same day
  expect(focusOn(p, "2026-07-31")).toBeNull()
  expect(focusOn(p, "2026-08-10")?.key).toBe("three")
  expect(focusOn(p, "2026-08-16")?.key).toBe("tov")
  expect(askAgain(p, "2026-08-10")).toBe(false)
  expect(askAgain(p, "2026-08-16")).toBe(true)
  expect(askAgain(addPick(p, "tov", "2026-08-17"), "2026-08-16")).toBe(false)
  expect(focusOn(addPick(p, "", "2026-08-18"), "2026-08-20")).toBeNull()
  expect(focusFrom(["Something else", "Steals"])).toBe("stocks")
})

it.skipIf(!existsSync(FILE))("every focus reads every night from earlier nights only", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  const { nightsOf } = await import("@/lib/nightReport")
  const seen = new Map<string, number>()
  for (const p of state.players) for (const d of nightsOf(state, p.id)) for (const f of FOCUSES) {
    const picks: Pick[] = [{ key: f.key, day: "2026-01-01" }]
    const r = focusNight(state, p.id, picks, d)!
    seen.set(r.result, (seen.get(r.result) ?? 0) + 1)
    expect(r.text).not.toMatch(/[—!]|undefined|NaN|null/)
    expect(focusNight({ ...state, games: state.games.filter((g) => g.date <= d) }, p.id, picks, d)).toEqual(r)
  }
  for (const k of ["better", "same", "notYet", "thin"]) expect(seen.get(k), k).toBeGreaterThan(5)
  expect(focusNight(state, "ben", [{ key: "three", day: "2026-09-01" }], "2026-08-16")).toBeNull()
})
