// Run by the build (the `winSharesFit` plugin in vite.config.ts), never by the page: works out the classic win-share fit for the
// published league data with the classic layer set up as App sets it up for a first visit (default filters), so the page can ship
// it. legacy-core uses it only while the rows match its own (winSharesFitKept), so a wrong guess here only means the page fits.
import { winSharesFitRecord } from "@/lib/legacy-core"
import { syncLegacy } from "@/lib/legacy"
import { setAppGames, setSeasonStart } from "@/lib/matchup"
import { setPaceGames } from "@/lib/per"
import { setFilmedGames, setFilters } from "@/lib/filters"
import { defaultToggles } from "@/lib/toggles"
import { forVisitors } from "@/lib/visibility"
import type { PooleanState } from "@/lib/types"

export function fitFor(data: PooleanState): { key: string; fit: unknown } | null {
  const state = forVisitors(data)
  setSeasonStart(state.currentSeasonStartedAt)
  setAppGames(state.games)
  setPaceGames(state.games)
  setFilmedGames(state.games.filter((g) => !g.liveInProgress && g.scoringEvents.length > 0).length)
  const toggles = defaultToggles()
  setFilters({ imbalanced: toggles.imbalanced, outliers: toggles.outliers, currentRules: false })
  syncLegacy({ ...state }, toggles)
  const rec = winSharesFitRecord() as { key: string; fit: unknown }
  return rec.fit ? rec : null
}
