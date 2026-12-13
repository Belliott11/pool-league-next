import { expect, test, vi } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

const file = "public/test-data.json"
const live = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as PooleanState) : null
const T = { imbalanced: false, pastSeasons: false, outliers: true }

// The pages ask for the classic layer on every render; copying the league data and dropping the stat table each time cost a tab
// switch about 40 ms on a phone, so the same data and filters keep what the layer already worked out.
test.skipIf(!live)("syncing the same data and filters again keeps the classic layer's answers", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const { syncLegacy, syncLegacyFor } = await import("@/lib/legacy")
  const lc = (await import("@/lib/legacy-core")) as unknown as { computeLeaderboard: () => unknown[] }
  syncLegacyFor(live!, T)
  const first = lc.computeLeaderboard()
  syncLegacyFor(live!, { ...T })
  expect(lc.computeLeaderboard()).toBe(first)
  // New data, or other filters, start again.
  syncLegacyFor({ ...live! }, T)
  const second = lc.computeLeaderboard()
  expect(second).not.toBe(first)
  syncLegacyFor({ ...live! }, { ...T, imbalanced: true })
  expect(lc.computeLeaderboard()).not.toBe(second)
  // A plain sync in between (another page, a test) is never mistaken for the last one.
  const s = { ...live! }
  syncLegacyFor(s, T)
  const third = lc.computeLeaderboard()
  syncLegacy(live!, T)
  syncLegacyFor(s, T)
  expect(lc.computeLeaderboard()).not.toBe(third)
  vi.unstubAllGlobals()
})
