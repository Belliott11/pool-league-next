import { expect, test, vi } from "vitest"
import fs from "node:fs"
import type { PooleanState } from "@/lib/types"

const file = "public/test-data.json"
const live = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as PooleanState) : null
const T = { imbalanced: false, pastSeasons: false, outliers: true }

// The build works out the win-share fit once and ships it; a phone with no fit of its own uses it only while the rows it came from
// are the phone's rows, and fits as before otherwise.
test.skipIf(!live)("a shipped fit is used only for the rows it was made from", async () => {
  const store = new Map<string, string>()
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
  const { syncLegacy } = await import("@/lib/legacy")
  const lc = (await import("@/lib/legacy-core")) as unknown as {
    winSharesFitRecord: () => { key: string; fit: { intercept: number } }
    setWinSharesFitSeed: (s: unknown) => void
    winSharesFitKept: () => boolean
    computeWinSharesWeights: () => { intercept: number }
  }
  syncLegacy(live!, T)
  const made = lc.winSharesFitRecord()
  expect(made.fit).toEqual(lc.computeWinSharesWeights())
  // Nothing kept and no seed: the page has to fit.
  store.clear()
  syncLegacy(live!, T)
  expect(lc.winSharesFitKept()).toBe(false)
  // A seed for these rows: kept, and the same numbers as fitting.
  const marked = { key: made.key, fit: { ...made.fit, intercept: 12345 } }
  lc.setWinSharesFitSeed(marked)
  expect(lc.winSharesFitKept()).toBe(true)
  expect(lc.computeWinSharesWeights().intercept).toBe(12345)
  // A seed for other rows is ignored.
  store.clear()
  lc.setWinSharesFitSeed({ key: "other", fit: marked.fit })
  syncLegacy(live!, T)
  expect(lc.winSharesFitKept()).toBe(false)
  expect(lc.computeWinSharesWeights()).toEqual(made.fit)
  lc.setWinSharesFitSeed(null)
  vi.unstubAllGlobals()
})
