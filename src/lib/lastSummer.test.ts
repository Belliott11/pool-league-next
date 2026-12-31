import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { allResults, oldGames } from "@/lib/hallOfFame"
import { oddsPace, pace, readySummers, summerBefore, tugPace, winsPace } from "@/lib/lastSummer"
import { setAppGames } from "@/lib/matchup"
import { oddsRace } from "@/lib/oddsRace"
import { tugOfWar, tugWords, tugYears } from "@/lib/tugOfWar"
import { turnout } from "@/lib/turnout"
import type { PooleanState } from "@/lib/types"
import { winRace } from "@/lib/winRace"

// Last summer behind this one, tried on a made-up summer 2027.
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const live = "public/test-data.json"

/** Next summer made up from last summer's nights, for `nights` of them, with the winners turned round on every third game. */
function pretendSummer(rows: { date: string; won: string[]; lost: string[] }[], nights: number): PooleanState["games"] {
  const dates = [...new Set(rows.map((r) => r.date))].sort().slice(0, nights)
  return rows.filter((r) => dates.includes(r.date)).map((r, i) => {
    const [w, l] = i % 3 === 1 ? [r.lost, r.won] : [r.won, r.lost]
    return { id: `pretend-${i}`, date: `${Number(r.date.slice(0, 4)) + 1}${r.date.slice(4)}`, teamA: w, teamB: l, teamAScore: 16, teamBScore: 10, winner: "A", scoringEvents: [], turnoverEvents: [], reboundEvents: [], stats: [...w.map((id, k) => ({ playerId: id, pts: k ? 0 : 16 })), ...l.map((id, k) => ({ playerId: id, pts: k ? 0 : 10 }))] } as unknown as PooleanState["games"][number]
  })
}


test("a line against the same night last summer, in words", () => {
  expect(pace([2, 5], [1, 2, 9])).toEqual({ n: 2, now: 5, then: 2, gap: 3, all: null })
  expect(pace([2, 5, 6], [1, 9])).toMatchObject({ gap: -3, all: 2 })
  expect(pace([2], undefined)).toBeNull()
  expect(winsPace("Ben", pace([2, 5], [1, 2, 9])!, "wins", "2026")).toBe("Ben: 5 wins after 2 nights, 3 more than at the same point in summer 2026.")
  expect(winsPace("Ben", pace([1], [1, 2])!, "wins", "2026")).toBe("Ben: 1 win after 1 night, the same as at the same point in summer 2026.")
  expect(winsPace("Ben", pace([0, 1, 1], [1, 4])!, "wins", "2026")).toBe("Ben: 1 win after 3 nights, 3 fewer than in all 2 nights of summer 2026.")
  expect(winsPace("Zach", pace([-1, -2], [0, 1])!, "net", "2026")).toBe("Zach: 2 under .500 after 2 nights, 3 worse than at the same point in summer 2026.")
  expect(oddsPace("Ben", pace([0.5, 1.24], [0.1, 0.31])!, "2026")).toBe("Ben: 1.2 wins above the odds after 2 nights, 0.9 better than at the same point in summer 2026.")
  expect(tugPace("Ben", "Zach", [1, 0, 1, 2], [-1, 0, -1, 0, 1], "2026")).toBe("After 4 games this summer: Ben leading 3-1. At the same point in summer 2026: level at 2-2.")
  expect(tugPace("Ben", "Zach", [1, 0, -1, -2], [1, 2, 3], "2026")).toBe("After 4 games this summer: Zach leading 3-1. All 3 games in summer 2026: Ben leading 3-0.")
})

test("a summer waits for three nights and three players with enough games", () => {
  const night = (date: string, k: number) => Array.from({ length: k }, () => ({ date, ids: ["a", "b", "c", "d"] }))
  const full = [...night("2026-07-01", 2), ...night("2026-07-02", 2), ...night("2026-07-03", 2)]
  expect(readySummers([...full, ...night("2027-06-01", 9), ...night("2027-06-02", 9)], 5)).toEqual(["2026"])
  expect(readySummers([...full, ...night("2027-06-01", 9), ...night("2027-06-02", 9), ...night("2027-06-03", 1)], 5)).toEqual(["2026", "2027"])
  expect(readySummers(night("2027-06-01", 1), 5)).toEqual(["2027"])
  expect([summerBefore(["2026", "2027"], "2027"), summerBefore(["2026", "2027"], "2026"), summerBefore(["2026"], "2026")]).toEqual(["2026", null, null])
})

test.skipIf(!fs.existsSync(live))("a made-up summer 2027: nothing changes for two nights, then every chart has last summer behind it", () => {
  const j = JSON.parse(fs.readFileSync(live, "utf8"))
  const now: PooleanState = j.data ?? j
  const rows = allResults(now, oldGames())
  const at = (nights: number): PooleanState => ({ ...now, games: [...now.games, ...pretendSummer(rows, nights)] })
  for (const n of [1, 2]) {
    expect(winRace(at(n))).toEqual(winRace(now))
    expect(oddsRace(at(n))!.year).toBe("2026")
    expect(turnout(at(n))!.year).toBe("2026")
  }
  const lastOdds = oddsRace(now)!
  const s = { ...at(6), currentSeasonStartedAt: "2027-06-01" }
  setAppGames(s.games)
  if (process.env.PRETEND) fs.writeFileSync(process.env.PRETEND, JSON.stringify(s)) // for pictures: next summer, six nights in
  const race = winRace(s)!, before = winRace(s, "2026")!
  expect([race.year, race.years, race.dates.length]).toEqual(["2027", ["2026", "2027"], 6])
  expect(before.lines).toEqual(winRace(now)!.lines)
  const ben = race.lines.find((l) => l.id === "ben")!
  expect(pace(ben.wins, before.lines.find((l) => l.id === "ben")!.wins)).toMatchObject({ n: 6, all: null })
  expect(oddsRace(s, "2026")!.lines).toEqual(lastOdds.lines)
  expect(oddsRace(s)!.year).toBe("2027")
  expect(tugYears(s, "ben", "zach")).toEqual(["2026", "2027"])
  const [a, b, all] = [tugOfWar(s, "ben", "zach", undefined, "2026")!, tugOfWar(s, "ben", "zach", undefined, "2027")!, tugOfWar(s, "ben", "zach")!]
  expect(all.steps.length).toBe(a.steps.length + b.steps.length)
  expect(tugWords(a, "Ben", "Zach")).toBe(tugWords(tugOfWar(now, "ben", "zach")!, "Ben", "Zach"))
})
