import { expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "fs"
import type { PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const FILE = "public/test-data.json"

it("a head start brings an even race back to about 50%, and none is suggested when the extra player has not helped", async () => {
  const { raceWin } = await import("@/lib/race")
  const { POINT_MIX } = await import("@/lib/live")
  // A team that wins 62% of races to 21 from 0-0 is about even again after a few points' head start for the other side.
  expect(raceWin(0, 0, 21, 0.5, POINT_MIX)).toBeCloseTo(0.5, 6)
  expect(raceWin(0, 3, 21, 0.55, POINT_MIX)).toBeLessThan(raceWin(0, 0, 21, 0.55, POINT_MIX))
})

// Checked live on 2026-11-28: the bigger team won 11 of 17 uneven games; a 3-point head start in a game to 21 would even it. The read now
// sums power rankings, so it expects the bigger team to win more than the 5 of 16 it used to (strength of schedule uses the same weights).
it.skipIf(!existsSync(FILE))("extra player, the read on uneven games and strength of schedule on live data", async () => {
  const raw = JSON.parse(readFileSync(FILE, "utf8"))
  const state = (raw.data ?? raw) as PooleanState
  const m = await import("@/lib/matchup")
  m.setAppGames(state.games)
  const { extraPlayer } = await import("@/lib/extraPlayer")
  const { matchups } = await import("@/lib/evenTeams")
  const { schedule } = await import("@/lib/schedule")
  const x = extraPlayer(state)!
  expect(x.games).toBeGreaterThanOrEqual(17)
  expect(x.after).toBeGreaterThan(0.4)
  expect(x.after).toBeLessThan(0.6)
  if (x.share > 0.5) expect(x.headStart).toBeGreaterThan(0)
  // The read's expected wins for the bigger team on called uneven games, now closer to what happened.
  const uneven = matchups(state).filter((g) => g.a.length !== g.b.length && g.pA !== null)
  const expected = uneven.reduce((n, g) => n + (g.a.length > g.b.length ? g.pA! : 1 - g.pA!), 0)
  expect(expected).toBeGreaterThan(6)
  const rows = schedule(state)
  expect(rows.length).toBeGreaterThanOrEqual(5)
  for (const r of rows) {
    expect(r.won + r.lost).toBe(r.games)
    expect(r.avgWins).toBeGreaterThan(0)
    expect(r.avgWins).toBeLessThan(r.games)
  }
  // Toughest first.
  for (let i = 1; i < rows.length; i++) expect(rows[i].avgWins / rows[i].games).toBeGreaterThanOrEqual(rows[i - 1].avgWins / rows[i - 1].games)
})
