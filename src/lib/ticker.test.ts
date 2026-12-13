import { expect, test } from "vitest"
import { existsSync, readFileSync } from "fs"
import { clipKey } from "@/lib/clips"
import { headlineClip } from "@/lib/headlineClips"
import { tickerItems } from "@/lib/ticker"
import type { PooleanState } from "@/lib/types"

test("reads saved lines in order: last night, up next, season", () => {
  const state = {
    players: [],
    games: [{ id: "g", date: "2020-01-02", teamA: [], teamB: [], scoringEvents: [] }],
    publishedStories: { nights: { "2020-01-02": { quick: [], full: ["night line"] } }, going: ["going line"], season: ["season line"] },
  } as unknown as PooleanState
  const items = tickerItems(state)
  expect(items[0].text).toBe("night line")
  expect([...new Set(items.map((i) => i.tag).slice(1))]).toEqual(["Up next", "Season"])
})

test("nothing written means no bar", () => {
  expect(tickerItems({ players: [], games: [{ id: "g", date: "", teamA: [], teamB: [], scoringEvents: [{}] }, { id: "h", date: "", teamA: [], teamB: [], scoringEvents: [{}] }, ...Array(20).fill({ id: "x", date: "", teamA: [], teamB: [], scoringEvents: [{}] })] } as unknown as PooleanState)).toEqual([])
})

// Each headline's clip is worked out only when the bar comes to it (2026-12-13), in order, so a clip used by an earlier headline is still
// never used again: reading them in any order gives the same clips as working them all out first.
const FILE = "public/test-data.json"
const real = existsSync(FILE)
test.skipIf(!real)("clips are the same whichever headline is read first", () => {
  const data = JSON.parse(readFileSync(FILE, "utf8")) as PooleanState
  const items = tickerItems(data)
  expect(items.length).toBeGreaterThan(2)
  const used = new Set<string>()
  const last = data.games.filter((g) => !g.liveInProgress && g.date).map((g) => g.date).sort().at(-1)
  const nightIds = data.games.filter((g) => g.date === last).map((g) => g.id)
  const eager = items.map((it) => headlineClip(data, it.text, it.tag === "Up next" || it.tag === "Season" ? undefined : nightIds, undefined, used))
  const backwards = items.slice().reverse().map((it) => it.clip).reverse()
  expect(backwards.map((c) => c && clipKey(c))).toEqual(eager.map((c) => c && clipKey(c)))
  expect(eager.some(Boolean)).toBe(true)
})
