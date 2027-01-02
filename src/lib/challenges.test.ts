import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import { challengeLeaders, challengeRecords, CHALLENGES, challengeScore, challengeSeason, lastResults, onAlready, readChallenge, recordText, shownFor, waitingFor, type Challenge } from "@/lib/challengeCore"
import { CHALLENGE_WHAT, challengeNews } from "@/lib/challengeWords"
import { partyToday } from "@/lib/partyToday"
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

it("a summer's challenges finish on October 1, and the next ones are for the summer after", () => {
  const empty = { games: [], players: [], openingNight: { date: "2027-06-01" } } as unknown as PooleanState
  expect(challengeSeason(empty, "2027-01-02")).toBe("2027")
  expect(challengeSeason(empty, "2027-09-30")).toBe("2027")
  expect(challengeSeason(empty, "2027-10-01")).toBe("2028")
  expect(challengeSeason(empty, "2028-03-01")).toBe("2028")
  expect(lastResults(empty, "2027-10-01")).toBe("2027")
  const all = [c({ season: "2027" }), c({ id: "2", season: "2027", status: "open" }), c({ id: "3", season: "2028", status: "open" })]
  expect(shownFor(all, "zach", "2028", true, "2027").map((x) => x.id)).toEqual(["3", "1"])
})

it.skipIf(!existsSync(FILE))("the record counts finished challenges only, and each win is somebody's loss", () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  const all = CHALLENGES.map((x, i) => c({ id: String(i), kind: x.kind }))
  expect(challengeRecords(state, all, "2026-09-30")).toEqual([])
  const on = challengeRecords(state, [...all, c({ id: "x", status: "ended" }), c({ id: "y", season: "2027" })], "2026-10-01")
  const [a, b] = [on.find((r) => r.id === "ben")!, on.find((r) => r.id === "zach")!]
  expect([a.won, a.lost, a.even]).toEqual([b.lost, b.won, b.even])
  expect(a.won + a.lost + a.even).toBe(all.filter((x) => challengeScore(state, x, String, "2026-10-01").counts).length)
  expect(a.won + a.lost).toBeGreaterThan(5)
  expect(recordText({ id: "", won: 2, lost: 1, even: 0 }) + recordText({ id: "", won: 2, lost: 1, even: 1 })).toBe("2-12-1-1")
  // While it runs, the same person is in front as the one who would win it.
  const lead = challengeLeaders(state, all, "2026-09-30")
  expect(Object.values(lead).filter((x) => x === "ben").length).toBe(a.won)
  expect(challengeLeaders(state, all, "2026-10-01")).toEqual({})
})

it("the alert's words are the page's, and its copy is the same", () => {
  expect(CHALLENGE_WHAT).toEqual(Object.fromEntries(CHALLENGES.map((x) => [x.kind, x.what])))
  expect(challengeNews("passed", "ppg", "2027", "Zach")).toEqual({ title: "Zach passed you", body: "More points a game in summer 2027. Tap to see the numbers." })
  expect(challengeNews("sent", "nope", "2027", "Zach")).toBeNull()
  expect(readFileSync("supabase/functions/challenge-alerts/challengeWords.ts", "utf8")).toBe(readFileSync("src/lib/challengeWords.ts", "utf8"))
  expect(readFileSync("supabase/functions/challenge-alerts/webpush.ts", "utf8")).toBe(readFileSync("supabase/functions/game-alerts/webpush.ts", "utf8"))
})

it.skipIf(!existsSync(FILE))("the party day card: your one thing, rivals who are coming first, and who you have not called", () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8")), state = (raw.data ?? raw) as PooleanState
  const challenges = [c({ id: "1", to: "zach" }), c({ id: "2", to: "adam", at: "2026-02-01" }), c({ id: "3", status: "open" }), c({ id: "4", from: "zach", to: "adam" })]
  const ask = (calls = {}, coming = ["ben", "adam", "evan", "somebody-new"]) => partyToday(state, "ben", { coming, calls, challenges, picks: [{ key: "close", day: "2026-08-01" }], name: String, day: "2026-09-01" })
  const t = ask()
  expect(t.focus?.key).toBe("close")
  expect(t.challenges.map((x) => [x.rival, x.here])).toEqual([["adam", true], ["zach", false]])
  expect(t.toCall).toEqual(["adam", "evan"]) // nobody new, and never yourself
  const after = ask({ ben: { adam: [{ day: "2026-09-01", calls: [] }] } })
  expect([after.toCall, after.called]).toEqual([["evan"], 1])
  expect(ask({}, []).toCall).toEqual([])
})
