import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"
const live = async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  ;(await import("@/lib/pronouns")).setPronouns(state.players)
  return state
}

// Last summer's games again a year later, with what one player did on the catch turned round.
const nextSummer = (state: PooleanState, made: boolean): PooleanState => {
  const again = state.games.map((g): Game => ({
    ...g, id: `n-${g.id}`, date: g.date.replace("2026", "2027"),
    scoringEvents: g.scoringEvents.map((e) => (e.scorerId === "ben" && e.shotType === "catchAndShoot" ? { ...e, made } : e)),
  }))
  return { ...state, games: [...state.games, ...again] }
}

it.skipIf(!existsSync(FILE))("every line has its plays, and the plays are the ones it counts", async () => {
  const state = await live(), { planned, tipPlays } = await import("@/lib/gameplan")
  for (const p of planned(state, "ben")) for (const t of [...p.stop, ...p.score]) {
    expect(tipPlays(state, t.plays).length, `${p.id} ${t.say}`).toBeGreaterThan(0)
    if (t.area) expect(t.why).toContain(` of ${t.plays.length} `)
    for (const v of tipPlays(state, t.plays)) if (t.area) expect(v.player).toBe(p.id)
  }
})

it.skipIf(!existsSync(FILE))("a new summer counts double, and a real change is said", async () => {
  const state = await live(), { gameplan } = await import("@/lib/gameplan")
  const now = gameplan(state, "ben")!, hot = gameplan(nextSummer(state, true), "ben")!, same = gameplan({ ...state }, "ben")!
  expect(now.changed).toBeNull()
  expect(same).toEqual(now)
  expect(now.stop.some((t) => t.say === "Back off on the catch")).toBe(true)
  expect(hot.stop.some((t) => t.say === "Back off on the catch")).toBe(false)
  expect(hot.stop.some((t) => t.area === "catch" && t.key === "take")).toBe(true)
  expect(hot.changed).toMatch(/^Better off the catch than last summer: 15 of 15 this summer, 3 of 15 last summer\.$/)
})

it.skipIf(!existsSync(FILE))("the plan check uses earlier nights only, and its counts match the night", async () => {
  const state = await live(), { planCheck } = await import("@/lib/planCheck"), { nightsOf } = await import("@/lib/nightReport")
  let seen = 0
  for (const p of state.players) for (const d of nightsOf(state, p.id)) {
    const rows = planCheck(state, p.id, d)
    seen += rows.length
    expect(rows.length).toBeLessThanOrEqual(3)
    expect(planCheck({ ...state, games: state.games.filter((g) => g.date <= d) }, p.id, d)).toEqual(rows) // later nights change nothing
    expect(planCheck(state, p.id, d, new Set())).toEqual([])
    for (const them of new Set(rows.map((r) => r.them))) expect(new Set(planCheck(state, p.id, d, new Set([them])).map((r) => r.them))).toEqual(new Set([them]))
    for (const r of rows) {
      expect(r.say + r.text).not.toMatch(/[—!]|undefined|NaN|\bthem\b|\btheir\b|\bthey\b/)
      for (const ref of r.plays) {
        const g = state.games.find((x) => x.id === ref.game)!
        expect(g.date).toBe(d)
        expect(g.teamA.includes(p.id)).toBe(g.teamB.includes(r.them)) // across from each other
      }
    }
  }
  expect(seen).toBeGreaterThan(10)
  const first = state.players.flatMap((p) => nightsOf(state, p.id)).sort()[0]
  for (const p of state.players) expect(planCheck(state, p.id, first)).toEqual([])
})
