import { test } from "vitest"
import fs from "node:fs"
import path from "node:path"

// Writes the answers Poolean's shared/stats has to match (scripts/shared-stats.mjs). Only runs with SHARED_STATS_DIR set to a Poolean
// checkout; the league itself is built by Poolean's fixture, so both repos compute on exactly the same games.
const dir = process.env.SHARED_STATS_DIR
test.skipIf(!dir)("write the expected answers for Poolean's shared/stats", async () => {
  const fixtures = path.resolve(dir!, "scripts/tests/fixtures")
  const { league } = await import(/* @vite-ignore */ path.join(fixtures, "shared-stats-league.mjs"))
  const state = league()
  const { setSeasonStart, setAppGames, predictRealMatchup } = await import("@/lib/matchup")
  const { setPaceGames } = await import("@/lib/per")
  const { setFilmedGames } = await import("@/lib/filters")
  const { computeLeaderboard } = await import("@/lib/stats")
  const { pointsAdded } = await import("@/lib/epa")
  const { winChancePlays } = await import("@/lib/wpaPlays")
  setSeasonStart(null)
  setAppGames(state.games)
  setPaceGames(state.games)
  setFilmedGames(state.games.length)
  const out = {
    leaderboard: computeLeaderboard(state).map((r) => ({ ...r, player: r.player.id })),
    pointsAdded: pointsAdded(state).rows,
    winChancePlays: winChancePlays(state).rows,
    matchup: predictRealMatchup(["ben", "adam"], ["zach", "evan"]),
    matchupNew: predictRealMatchup(["p-ace", "p-eight"], ["p-two", "p-three"]),
  }
  fs.writeFileSync(path.join(fixtures, "shared-stats-expected.json"), JSON.stringify(out, null, 1) + "\n")
})
