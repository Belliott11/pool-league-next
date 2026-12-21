import { expect, test } from "vitest"
import { pairKey, partnerGrid } from "@/lib/partnerGrid"
import { pointsRecipe } from "@/lib/pointsRecipe"
import { nightsInFront, winRace } from "@/lib/winRace"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// The summer race, points recipe and partner grid (2026-12-21).

let n = 0
const shot = (scorerId: string, points: 1 | 2 | 3, more: Partial<ScoringEvent> = {}): ScoringEvent => ({ id: `s${n++}`, scorerId, points, made: true, videoTime: n, ...more }) as ScoringEvent
const box = (id: string, pts: number) => ({ playerId: id, pts })
// A finished game a and c against b and d, won by the side named.
const game = (date: string, win: "A" | "B", events: ScoringEvent[] = [shot(win === "A" ? "a" : "b", 2)]) =>
  ({ id: `g${n++}`, date, teamA: ["a", "c"], teamB: ["b", "d"], foulEvents: [], stealEvents: [], turnoverEvents: [], scoringEvents: events,
    stats: [box("a", win === "A" ? 2 : 0), box("b", win === "B" ? 2 : 0)], winner: win }) as unknown as Game
const stateOf = (games: Game[]) => ({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() })), games }) as unknown as PooleanState

test("summer race: wins and wins less losses added up night by night", () => {
  const s = stateOf([game("2031-07-01", "A"), game("2031-07-01", "A"), game("2031-07-08", "B"), game("2031-07-15", "B"), game("2031-07-15", "B")])
  const r = winRace(s, undefined, [])!
  expect(r.dates).toEqual(["2031-07-01", "2031-07-08", "2031-07-15"])
  const a = r.lines.find((l) => l.id === "a")!
  const b = r.lines.find((l) => l.id === "b")!
  expect(a.wins).toEqual([2, 2, 2])
  expect(a.net).toEqual([2, 1, -1])
  expect(b.wins).toEqual([0, 1, 3])
  // a and c led on wins after nights 1 and 2, b and d after the last.
  expect(nightsInFront(r).get("a")).toBe(2)
  expect(nightsInFront(r).get("b")).toBe(1)
  expect(nightsInFront(r, "net").get("b")).toBe(1)
  expect(winRace(stateOf([]), undefined, [])).toBeNull()
})

test("points recipe: 2s and 3s on their own or off a pass, and free throws, adding back to every point", () => {
  const evs = [shot("a", 2), shot("a", 2, { assistId: "c" }), shot("a", 3), shot("a", 3, { assistId: "c" }), shot("a", 1), shot("a", 2, { made: false })]
  const r = pointsRecipe(stateOf([game("2031-07-01", "A", evs), game("2031-07-02", "A", evs), game("2031-07-03", "A", evs)]))
  const a = r.rows.find((x) => x.id === "a")!
  expect(a.points).toBe(33)
  expect(a.share).toEqual({ two: 6 / 33, twoAst: 6 / 33, three: 9 / 33, threeAst: 9 / 33, ft: 3 / 33 })
  expect(Object.values(a.share).reduce((x, y) => x + y, 0)).toBeCloseTo(1)
  expect(r.league.three).toBeCloseTo(9 / 33)
})

test("partner grid: each pair's record on the same team, leaning toward even", () => {
  const g = partnerGrid(stateOf(Array.from({ length: 9 }, (_, i) => game(`2031-07-${String(i + 1).padStart(2, "0")}`, i < 6 ? "A" : "B"))), [])
  expect(g.ids.sort()).toEqual(["a", "b", "c", "d"])
  const ac = g.cells.get(pairKey("c", "a"))!
  expect([ac.w, ac.gp]).toEqual([6, 9])
  expect(ac.rate).toBeCloseTo((6 + 2.5) / 14)
  expect(g.cells.get(pairKey("a", "b"))).toBeUndefined()
})
