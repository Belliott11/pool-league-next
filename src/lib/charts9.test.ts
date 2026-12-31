import fs from "node:fs"
import { expect, test, vi } from "vitest"
import { matchups } from "@/lib/evenTeams"
import { beyondLuck, oddsRace, oddsWords } from "@/lib/oddsRace"
import { pointsRun, pointsRunWords, type RunStep } from "@/lib/pointsRun"
import { rankPaths, rankRace, rankWords } from "@/lib/rankRace"
import { currentRealSeason } from "@/lib/real"
import { spotCounts, spotOwners } from "@/lib/spotOwners"
import { zoneOfShot } from "@/lib/valueMap"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// The four charts added on 2026-12-31: wins against the odds, who owns which spot, how a game's points piled up, power rankings by night.

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const live = "public/test-data.json"
const league = (): PooleanState => { const j = JSON.parse(fs.readFileSync(live, "utf8")); return j.data ?? j }
const empty = { players: [], games: [] } as unknown as PooleanState

test("wins against the odds: each line ends on wins less expected, and a game's gains and losses cancel", () => {
  const r = oddsRace(empty)! // the old site's results alone
  const called = matchups(empty).filter((m) => m.pA !== null)
  expect(r.lines.length).toBeGreaterThan(5)
  for (const l of r.lines) {
    const mine = called.filter((m) => m.a.includes(l.id) || m.b.includes(l.id))
    expect(l.w + l.l).toBe(mine.length)
    expect(l.expected).toBeCloseTo(mine.reduce((s, m) => s + (m.a.includes(l.id) ? m.pA! : 1 - m.pA!), 0))
    expect(l.line).toHaveLength(r.dates.length)
    expect(l.line.at(-1)).toBeCloseTo(l.w - l.expected)
    expect(l.luck).toBeGreaterThan(0)
  }
  expect(r.lines.map((l) => l.over)).toEqual([...r.lines.map((l) => l.over)].sort((a, b) => b - a))
})

test("wins against the odds in words: luck gets its due", () => {
  const l = { id: "a", w: 12, l: 4, expected: 9.3, over: 2.7, luck: 2.3, line: [] }
  expect(beyondLuck(l)).toBe(true)
  expect(oddsWords(l)).toBe("They won 12 of 16 when the odds expected 9.3, 2.7 more. Luck alone usually stays within 2.3, so this is more than that.")
  expect(oddsWords({ ...l, over: -1, luck: 3 })).toContain("1.0 fewer. Luck alone can do that")
  expect(oddsWords({ ...l, over: 0.2 })).toContain("almost exactly")
})

let n = 0
const shot = (scorerId: string, points: 2 | 3, x: number, y: number, made = true) => ({ id: `s${n++}`, scorerId, points, made, shotLocation: { x, y } }) as ScoringEvent
test("who owns which spot: most points, ties shared, nobody under the minimum", () => {
  const ev = [shot("a", 2, 50, 10), shot("a", 2, 50, 10), shot("b", 2, 50, 10), shot("b", 2, 50, 10, false), shot("a", 3, 10, 80), shot("a", 3, 10, 80), shot("b", 3, 10, 80), shot("b", 3, 10, 80), shot("b", 3, 90, 80), shot("b", 2, 10, 50, false)]
  const g = { id: "g", date: "2031-07-01", teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: ev, stats: [{ playerId: "a" }], winner: "A" } as unknown as Game
  const s = spotOwners({ players: [], games: [g] } as unknown as PooleanState)
  expect(Object.fromEntries(s.map((z) => [z.zone, z.owners]))).toEqual({ close: ["a"], "2-left": [], "3-left": ["a", "b"], "3-right": [] })
  expect(s[0].rows.map((r) => [r.id, r.points, r.made, r.shots, r.plays.length])).toEqual([["a", 4, 2, 2, 2], ["b", 2, 1, 2, 2]])
  expect(spotCounts(s)).toEqual([{ id: "a", n: 2 }, { id: "b", n: 1 }])
})

const steps = (list: [string, "A" | "B", number][]): RunStep[] => { let a = 0, b = 0; return list.map(([scorerId, side, points]) => { if (side === "A") a += points; else b += points; return { scorerId, side, points, a, b } }) }
test("how the points piled up: totals, who led from when, and a one-player stretch", () => {
  const r = pointsRun(steps([["x", "A", 2], ["y", "B", 3], ["x", "A", 2], ["z", "B", 2], ["x", "A", 3], ["c", "A", 2]]))!
  expect(r.lines.map((l) => [l.id, l.total, l.line])).toEqual([["x", 7, [0, 2, 2, 4, 4, 7, 7]], ["y", 3, [0, 0, 3, 3, 3, 3, 3]], ["c", 2, [0, 0, 0, 0, 0, 0, 2]], ["z", 2, [0, 0, 0, 0, 2, 2, 2]]])
  expect(r.top).toEqual({ ids: ["x"], points: 7, from: [4, 3] })
  expect(r.solo).toEqual({ id: "x", side: "A", baskets: 3, points: 7, from: [0, 0], to: [7, 5] })
  expect(pointsRunWords(r, (i) => i.toUpperCase())).toEqual(["X led the scoring with 7, in front for good from 4-3.", "X scored 3 straight baskets for Team A, from 0-0 to 7-5."])
  expect(pointsRunWords(pointsRun(steps([["x", "A", 3], ["y", "B", 2], ["x", "A", 2], ["y", "B", 3]]))!, (i) => i)).toEqual(["x and y tied for the most points with 5."])
  expect(pointsRunWords(pointsRun(steps([["x", "A", 3], ["y", "B", 2], ["x", "A", 2], ["y", "B", 2]]))!, (i) => i)[0]).toContain("from the first basket")
  expect(pointsRun(steps([["x", "A", 2]]))).toBeNull()
})

test("power rankings by night: the room's own places, gaps where a night was missed", () => {
  const r = rankRace()!
  const real = [...currentRealSeason()!.rankings].sort((a, b) => a.date.localeCompare(b.date))
  expect(r.dates).toEqual(real.map((x) => x.date))
  for (const l of r.lines) expect(l.places).toEqual(real.map((x) => x.players.find((p) => p.slug === l.id)?.rank ?? null))
  expect(r.first).toEqual(real.map((x) => x.players.find((p) => p.rank === 1)!.slug))
  expect(rankPaths([1, 2, null, 4])).toEqual({ on: [[[0, 1], [1, 2]], [[3, 4]]], gaps: [[[1, 2], [3, 4]]] })
  expect(rankWords({ id: "a", places: [], nights: 5, firsts: 0, best: 3 }, 15)).toBe("Ranked on 5 of 15 nights, 3rd at their best.")
  expect(rankRace([])).toBeNull()
})

test.skipIf(!fs.existsSync(live))("live data: every marked shot is in a spot, and each game's points add up", async () => {
  const s = league()
  const { filmedGames } = await import("@/lib/filmed")
  const { setAppGames } = await import("@/lib/matchup")
  const { timelineOf } = await import("@/lib/oddsTimeline")
  setAppGames(s.games)
  const own = spotOwners(s)
  const shots = own.reduce((t, z) => t + z.rows.reduce((u, r) => u + r.shots, 0), 0)
  expect(shots).toBeLessThanOrEqual(filmedGames(s).reduce((t, g) => t + g.scoringEvents.filter((e) => zoneOfShot(e.points, e.shotLocation ?? null)).length, 0))
  for (const g of s.games) {
    const t = timelineOf(s, g)
    const r = pointsRun(t.steps)
    if (!r) continue
    const last = t.steps.at(-1)!
    expect(r.lines.reduce((x, l) => x + l.total, 0)).toBe(last.a + last.b)
  }
  const race = oddsRace(s)!
  if (process.env.SAY) console.log(race.lines.map((l) => `${l.id}: ${oddsWords(l)}`).join("\n"), "\n", own.map((z) => `${z.zone}: ${z.rows.slice(0, 4).map((r) => `${r.id} ${r.points} (${r.made}/${r.shots})`).join(", ")} -> ${z.owners}`).join("\n"), "\n", s.games.map((g) => { const r = pointsRun(timelineOf(s, g).steps); return r && `${g.date} ${pointsRunWords(r, (i) => i).join(" ")}` }).join("\n"), "\n", rankRace()!.lines.map((l) => `${l.id} ${rankWords(l, 15)}`).join("\n"))
})
