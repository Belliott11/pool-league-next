// Run by the build (the `buildSeeds` plugin in vite.config.ts), never by the page: works out what a first visit would otherwise work
// out on the phone, for the published league data with everything set up as App sets it up for a first visit (default filters):
// the classic win-share fit, and every game's drama rating. legacy-core uses the fit only while the rows match its own
// (winSharesFitKept) and drama.ts the dramas only while the games match (dramaKey), so a wrong guess here only means the page works
// them out itself.
import { dramaSeedFor, type DramaSeed } from "@/lib/drama"
import { winSharesFitRecord } from "@/lib/legacy-core"
import { syncLegacy } from "@/lib/legacy"
import { setAppGames, setSeasonStart } from "@/lib/matchup"
import { setPaceGames } from "@/lib/per"
import { setFilmedGames, setFilters } from "@/lib/filters"
import { defaultToggles } from "@/lib/toggles"
import { forVisitors } from "@/lib/visibility"
import type { PooleanState } from "@/lib/types"

export function seedsFor(data: PooleanState): { fit: { key: string; fit: unknown } | null; drama: DramaSeed } {
  const state = forVisitors(data)
  setSeasonStart(state.currentSeasonStartedAt)
  setAppGames(state.games)
  setPaceGames(state.games)
  setFilmedGames(state.games.filter((g) => !g.liveInProgress && g.scoringEvents.length > 0).length)
  const toggles = defaultToggles()
  setFilters({ imbalanced: toggles.imbalanced, outliers: toggles.outliers, currentRules: false })
  syncLegacy({ ...state }, toggles)
  const rec = winSharesFitRecord() as { key: string; fit: unknown }
  return { fit: rec.fit ? rec : null, drama: dramaSeedFor(state) }
}
