import fs from "node:fs"
import { expect, test } from "vitest"
import { nightOf, settleNights, typeOpening, withNights } from "@/lib/bookedNights"
import { gameNights, icsFor } from "@/lib/calendar"
import { startedByItself } from "@/lib/newSeason"
import { entriesOf, pastSeasons, priorSeason } from "@/lib/predictions"
import type { PooleanState } from "@/lib/types"

const at = (iso: string) => Date.parse(iso)
const game = (id: string, date: string, more = {}) => ({ id, date, teamA: ["a"], teamB: ["b"], winner: "A", scoringEvents: [], ...more })
const state = { players: [], games: [game("g1", "2026-07-29"), game("g2", "2026-08-16")], openingNight: { date: "2027-06-01", time: "16:00" }, currentSeasonStartedAt: null } as unknown as PooleanState
const june12 = { startsAt: at("2027-06-12T21:30:00Z"), endsAt: at("2027-06-13T01:00:00Z") }
const june19 = { startsAt: at("2027-06-19T21:00:00Z") }

test("the function's copy is this file", () => {
  expect(fs.readFileSync("supabase/functions/game-alerts/bookedNights.ts", "utf8")).toBe(fs.readFileSync("src/lib/bookedNights.ts", "utf8"))
})

test("a party's time reads as the league's own, whatever the phone's zone", () => {
  expect(nightOf(june12)).toEqual({ date: "2027-06-12", time: "17:30", end: "21:00" })
  expect(nightOf({ startsAt: at("2027-07-01T04:00:00Z") })).toEqual({ date: "2027-07-01", time: "00:00" })
  expect(nightOf({ startsAt: 0 })).toBeNull()
})

test("opening night is the first party booked, and the typed date when none is", () => {
  expect(withNights(state, [])).toBe(state)
  const s = withNights(state, [june19, june12])
  expect(s.openingNight).toEqual({ date: "2027-06-12", time: "17:30" })
  // A winter hangout is a night, never opening night.
  const winter = withNights(state, [{ startsAt: at("2027-01-16T23:00:00Z") }])
  expect(winter.openingNight).toEqual(state.openingNight)
  expect(gameNights(winter, "2027-01-01").map((n) => n.date)).toEqual(["2027-01-16", "2027-06-01"])
  // A party booked for the summer after.
  expect(withNights(state, [{ startsAt: at("2028-06-03T20:00:00Z") }]).openingNight?.date).toBe("2028-06-03")
  expect(withNights({ ...state, openingNight: null } as PooleanState, [june12]).openingNight?.date).toBe("2027-06-12")
})

test("once the summer has a game, opening night stays on the night it was played", () => {
  const played = { ...state, games: [...state.games, game("n", "2027-06-12")] } as unknown as PooleanState
  expect(withNights(played, [june12]).openingNight).toEqual({ date: "2027-06-12", time: "17:30" })
  expect(withNights(played, [june19]).openingNight?.date).toBe("2027-06-12")
  expect(withNights(played, []).openingNight?.date).toBe("2027-06-12")
  const practice = { ...state, games: [...state.games, game("n", "2027-05-12", { test: true })] } as unknown as PooleanState
  expect(withNights(practice, [june12]).openingNight?.date).toBe("2027-06-12")
})

test("a save keeps the date the editor typed and nothing laid over it", () => {
  const s = withNights(state, [june12])
  expect(settleNights({ ...s, note: 1 } as PooleanState)).toEqual({ ...state, note: 1 })
  expect(settleNights(typeOpening(s, { date: "2027-06-05" })).openingNight).toEqual({ date: "2027-06-05" })
  expect(typeOpening(state, null).openingNight).toBeNull()
  expect(settleNights(state)).toBe(state)
})

test("booked parties reach the calendar with their own times", () => {
  const s = withNights({ ...state, rsvps: [{ date: "2027-06-19", time: "15:00", playerIds: [] }] } as unknown as PooleanState, [june12, june19])
  const nights = gameNights(s, "2027-01-01")
  expect(nights).toEqual([
    { date: "2027-06-12", time: "17:30", end: "21:00", title: "Pool basketball: opening night" },
    { date: "2027-06-19", time: "17:00", title: "Pool basketball" },
  ])
  expect(icsFor(nights)).toContain("DTEND;TZID=America/New_York:20270612T210000")
})

test("the season starts with the first finished game of a later year", () => {
  const add = (...g: unknown[]) => ({ ...state, games: [...state.games, ...g] }) as unknown as PooleanState
  const today = "2027-07-01"
  expect(startedByItself(state, today)).toBe(state)
  for (const g of [game("t", "2027-06-12", { test: true }), game("l", "2027-06-12", { liveInProgress: true, winner: null }), game("u", "2027-06-12", { winner: null }), game("f", "2072-06-12")]) {
    const s = add(g)
    expect(startedByItself(s, today)).toBe(s)
  }
  const s = add(game("n2", "2027-06-19"), game("n", "2027-06-12"))
  const next = startedByItself(s, today)
  expect(next.currentSeasonStartedAt).toBe("2027-06-12")
  expect(next.seasonHistory).toEqual([{ label: "Summer 2026", startedAt: null, endedAt: "2027-06-12" }])
  expect(next.games).toBe(s.games)
  expect(startedByItself(next, today)).toBe(next)
  // Started by hand over the winter and not played since: that is this season already.
  const early = { ...s, currentSeasonStartedAt: "2026-11-01" }
  expect(startedByItself(early, today)).toBe(early)
  // Two summers on, both are closed.
  const two = startedByItself(add(game("n", "2027-06-12"), game("m", "2028-06-03")), "2028-07-01")
  expect(two.seasonHistory?.map((h) => h.label)).toEqual(["Summer 2026", "Summer 2027"])
  expect(two.currentSeasonStartedAt).toBe("2028-06-03")
})

test("predictions belong to the summer, so a moved opening night keeps them", () => {
  const all = [{ season: "2027-06-01", voter: "a", picks: { mvp: "a" } }, { season: "2026-07-01", voter: "a", picks: {} }]
  expect(entriesOf(all, "2027-06-12").map((e) => e.picks.mvp)).toEqual(["a"])
  expect(entriesOf(all, undefined)).toEqual([])
  expect(priorSeason(["2027-06-01", "2026-07-01"], "2027-06-12")).toBe("2026-07-01")
  expect(priorSeason(["2027-06-01"], "2027-06-12")).toBe("")
  // The old date is the same summer, not a finished one.
  expect(pastSeasons({ ...state, openingNight: { date: "2027-06-12" } }, [all[0]])).toEqual([])
})
