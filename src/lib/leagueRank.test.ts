import { expect, test, vi } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

const file = "public/test-data.json"
const live = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as PooleanState) : null

// The Player page shows the cheap ranks at once and adds Win Shares (a fit that takes about half a second on a phone the first
// time) after the page has painted, so the two together have to be exactly the classic list.
test.skipIf(!live)("the quick ranks are the classic ranks without Win Shares, in the same order", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const { syncLegacy } = await import("@/lib/legacy")
  const lc = (await import("@/lib/legacy-core")) as unknown as { computeLeagueRanks: (id: string) => { key: string }[] }
  const { quickRanks, SLOW_RANKS } = await import("@/lib/leagueRank")
  syncLegacy(live!, { imbalanced: false, pastSeasons: false, outliers: true })
  for (const p of live!.players) {
    const full = lc.computeLeagueRanks(p.id)
    expect(quickRanks(p.id)).toEqual(full.filter((r) => !SLOW_RANKS.includes(r.key)))
  }
  vi.unstubAllGlobals()
})
