import { expect, test } from "vitest"
import { gameClips, reviewKey } from "@/lib/clips"
import { mixtapePlays } from "@/lib/mixtape"
import type { PooleanState } from "@/lib/types"

const ev = (id: string, scorerId: string, t: number, extra: object = {}) => ({ id, scorerId, points: 2 as const, made: true, videoTime: t, ...extra })
const state = (events: object[], extra: object = {}) =>
  ({
    players: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    games: [{ id: "g1", date: "2026-10-01", videoUrl: "https://x/v.mp4", teamA: ["a"], teamB: ["b"], stats: [], scoringEvents: events, turnoverEvents: [], stealEvents: [], foulEvents: [], ...extra }],
  }) as unknown as PooleanState

test("a mixtape keeps only plays that go well for its player", () => {
  const base = state([ev("1", "a", 10, { dunk: true }), ev("2", "a", 30, { points: 3 }), ev("3", "a", 50, { made: false, blockerId: "b" })])
  const dunkKey = reviewKey(gameClips(base, base.games[0]).find((c) => c.kind === "dunk")!)
  const s = state(base.games[0].scoringEvents, { clipReviews: [{ key: dunkKey, verdict: "keep", looks: { a: "bad" } }], plays: [{ id: "p", type: "lowlight", start: 70, end: 80, playerId: "a" }] })
  const a = mixtapePlays(s, "a", 6)
  expect(a.map((c) => c.kind)).toEqual(["three"])
  // B's block on A is B's moment, and a good one.
  expect(mixtapePlays(s, "b", 6).map((c) => c.kind)).toEqual(["block"])
})

test("a mixtape never holds stills or someone else's play, and stops at the limit", () => {
  const s = state([ev("1", "a", 10), ev("2", "a", 30), ev("3", "a", 50), ev("4", "b", 70)])
  const plays = mixtapePlays(s, "a", 2)
  expect(plays).toHaveLength(2)
  expect(plays.every((c) => c.playerId === "a" && c.kind !== "still")).toBe(true)
})
