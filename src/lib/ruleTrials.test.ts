import { describe, expect, it } from "vitest"
import fs from "node:fs"
import { trialNights, trialOn, trialResult } from "@/lib/ruleTrials"
import type { PooleanState } from "@/lib/types"

describe.skipIf(!fs.existsSync("public/test-data.json"))("trial rules (live data)", () => {
  it("compares a trial's nights with nights under no trial", () => {
    const state = JSON.parse(fs.readFileSync("public/test-data.json", "utf8")) as PooleanState
    const trial = { id: "t", name: "Line moved in", detail: "", dates: ["2026-08-16"] }
    const withTrial = { ...state, ruleTrials: [trial] }
    const r = trialResult(withTrial, trial)
    const night = state.games.filter((g) => g.date === "2026-08-16" && g.scoringEvents.length > 0 && !g.liveInProgress && !g.test).length
    expect(r.trialGames).toBe(night)
    expect(r.otherGames).toBe(state.games.filter((g) => g.scoringEvents.length > 0 && !g.liveInProgress && !g.test).length - night)
    if (night >= 3) expect(r.rows.some((x) => x.label === "3s made")).toBe(true)
    expect(trialOn(withTrial, "2026-08-16")?.name).toBe("Line moved in")
    expect(trialOn(withTrial, "2026-08-10")).toBeNull()
  })
})

describe("a trial set for the first night", () => {
  const trial = { id: "t", name: "No hugs", detail: "", dates: [], firstOf: "2027" }
  const game = (date: string, test = false) => ({ id: date, date, test, scoringEvents: [], events: [], teamA: [], teamB: [] })
  const league = (opening: string | null, games: unknown[] = []) => ({ games: [game("2026-08-16"), ...games], players: [], ruleTrials: [trial], openingNight: opening ? { date: opening } : null }) as unknown as PooleanState
  it("follows opening night, then a booked party, then the first night played", () => {
    expect(trialNights(league("2027-06-01"), trial)).toEqual(["2027-06-01"])
    expect(trialNights(league("2027-06-12"), trial)).toEqual(["2027-06-12"])
    expect(trialNights(league("2027-06-01"), trial, "2027-06-05")).toEqual(["2027-06-05"])
    const played = league("2027-06-01", [game("2027-06-13"), game("2027-06-06"), game("2027-05-30", true)])
    expect(trialNights(played, trial, "2027-06-20")).toEqual(["2027-06-06"])
    expect(trialOn(played, "2027-06-06")?.name).toBe("No hugs")
    expect(trialOn(played, "2027-06-13")).toBeNull()
  })
  it("has no night without a date, stays on its summer, and keeps nights added by hand", () => {
    expect(trialNights(league(null), trial)).toEqual([])
    expect(trialNights(league("2028-06-01"), trial, "2028-06-03")).toEqual([])
    expect(trialNights(league("2027-06-01"), { ...trial, dates: ["2027-06-20", "2027-06-01"] })).toEqual(["2027-06-01", "2027-06-20"])
  })
})
