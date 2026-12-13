// Bridge between the new app's React state and the extracted classic-site compute layer
// (legacy-core.ts, generated from dashboard/app.js). That module keeps its own copy of the state in
// module scope, so it has to be told whenever the state or a toggle changes.
import { normalizeLegacyState, setLegacyState, setHeatmapRenderer, setLegacyToggles, setStatsFrom, setTrendRenderer, setWinSharesFitSeed } from "./legacy-core"
import shippedFit from "virtual:win-shares-fit"
import { carryOver } from "./season"
import { heatmapHtml } from "./heatmapChart"
import { trendChartHtml } from "./trendChart"
import type { Toggles } from "./toggles"
import type { PooleanState } from "./types"

// Normalizes a deep copy (the legacy normalizer fills in missing fields in place) so React state
// is never mutated.
export function syncLegacy(state: PooleanState, toggles: Toggles) {
  last = null
  setLegacyState(normalizeLegacyState(structuredClone(state)))
  setLegacyToggles(toggles)
  setStatsFrom(carryOver(state)?.from ?? null)
}

// The same, skipped when the layer already holds this copy of the data under the same filters, so a page can ask on every render
// (a returning page re-syncs after another page synced its own data) without copying the data and dropping the layer's answers.
let last: { state: PooleanState; key: string } | null = null
export function syncLegacyFor(state: PooleanState, toggles: Toggles) {
  const key = `${toggles.imbalanced}|${toggles.pastSeasons}|${toggles.outliers}`
  if (last && last.state === state && last.key === key) return
  syncLegacy(state, toggles)
  last = { state, key }
}

// The classic trend panels hand their points to this instead of drawing their own chart.
setTrendRenderer(trendChartHtml)
setHeatmapRenderer(heatmapHtml)
// The build's win-share fit, used while it matches this page's rows (see legacy-core).
setWinSharesFitSeed(shippedFit)
