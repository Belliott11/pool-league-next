import { expect, test, vi } from "vitest"
import type { PooleanState } from "@/lib/types"

const calls: PooleanState[] = []
vi.mock("@/lib/clips", () => ({
  bestClips: (state: PooleanState) => {
    calls.push(state)
    return [{ gameId: "g1", time: 1 }, { gameId: "g2", time: 2 }]
  },
}))

test("empty-panel art picks its plays only when a panel asks, once per copy of the league data", async () => {
  const { setArt, artFor } = await import("@/lib/emptyArt")
  const a = { games: [] } as unknown as PooleanState
  const b = { games: [] } as unknown as PooleanState
  setArt(a)
  setArt(a)
  expect(calls).toHaveLength(0)
  const first = artFor("Some panel")
  expect(first?.state).toBe(a)
  expect(artFor("Some panel")?.clip).toBe(first?.clip) // same panel, same frame
  expect(calls).toHaveLength(1)
  setArt(b)
  expect(calls).toHaveLength(1)
  expect(artFor("Another")?.state).toBe(b)
  expect(calls).toHaveLength(2)
})
