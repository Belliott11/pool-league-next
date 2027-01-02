// Copies Intel's stats code into Poolean's shared/stats (AdamMirmina/poolean, issue #7), or checks that the copy there still matches.
//   node scripts/shared-stats.mjs ../poolean            copy (only import paths change)
//   node scripts/shared-stats.mjs ../poolean --check    exit 1 if any file differs
// Then regenerate the expected answers with Intel's code:
//   SHARED_STATS_DIR=../poolean npx vitest run src/lib/sharedStats.test.ts
// and run Poolean's own check there: node --test scripts/tests/shared-stats.test.mjs
import fs from "node:fs"
import path from "node:path"

export const FILES = ["advancedReads", "announcer", "awardRace", "awardText", "beatRate", "bets", "calibration", "clipCuts", "clips", "clipShare", "closeCall", "dayLoad", "debate", "draftLottery", "drama", "dreamMatchup", "epa", "evenTeams", "extraPlayer", "fantasy", "fatigue", "filmRoom", "filmed", "filters", "frameType", "form", "formTeams", "format", "formulaVersion", "gameFlow", "gamePreview", "goalDefs", "goalIdeas", "guardPlan", "guardedShooting", "hallOfFame", "headToHead", "improving", "insight", "legacy-core", "live", "liveBall", "matchup", "matchupRecord", "matchupSets", "milestones", "missMap", "momentum", "nbaComps", "newSeason", "nightRecap", "nightReport", "oddsTimeline", "offseason", "oldSite", "ordinal", "pastAwards", "per", "playOfYearCore", "playerCharts", "playerDefense", "playerGlance", "playerIdentity", "playByPlay", "playerName", "playerSim", "playWords", "pooleanGames", "bookedNights", "possessions", "predictions", "pronouns", "props", "race", "rankBoard", "ratings", "replay", "real", "recordingTime", "records", "reviews", "rivalries", "ruleIdeas", "ruleImpact", "ruleTrials", "rulebook", "sampleSize", "scoreAt", "scoreSplits", "schedule", "scorecard", "scouting", "season", "seasonDraft", "seasonPreview", "seasonTeams", "seasonTrades", "shotChoice", "shotQuality", "shotVolume", "site", "statAnswers", "stats", "store", "takeThree", "teammates", "terms", "thenNow", "tonightForm", "leagueTwins", "lineupLab", "netRating", "nightPlan", "ridge", "statSignal", "titleOdds", "trackCore", "trios", "tripPace", "tableCharts", "tripFlow", "passWeb", "bounceBack", "summerCalendar", "nightGlance", "playerShape", "winRace", "pointsRecipe", "partnerGrid", "shotMix", "defenseMap", "styleMap", "roleMap", "passMap", "leadTracker", "hotCold", "heartbeat", "resultStrip", "rankLadder", "ridingOn", "defenseLoad", "shotGrid", "distanceGrid", "dumbbellScale", "secondChances", "shotCurve", "deservedScore", "court", "waterfall", "enoughFilm", "labelSpots", "trust", "turnoverKinds", "types", "videoUrl", "voiceScore", "valueMap", "winImpact", "winsAdded", "weather", "weatherGame", "whatIfRules", "wpaPlays", "wrapped", "writtenReads", "scoreMap", "turnout", "takeaways", "pointShare", "gameDots", "oddsRace", "lastSummer", "spotOwners", "pointsRun", "rankRace", "beatGrid", "tugOfWar", "nightTeams", "shotSheet", "waitingCards", "gameplan", "planCheck", "planLooks", "ownPlan", "focus", "challengeCore", "partyToday"]
const DATA = ["advanced-reads.json", "preview-reads.json", "nba-profiles.json", "panel-hints.json", "poolean-seasons.json", "rulebook.json", "night-weather.json", "custom-headlines.json", "clip-shares.json", "clip-posters.json", "clip-cuts.json", "viewing-copies.json", "clip-loops.json", "trailer.json", "mixtapes.json", "night-reels.json", "clip-captions.json"]

const root = path.resolve(import.meta.dirname, "..")
const dir = process.argv[2]
const check = process.argv.includes("--check")
if (!dir) {
  console.error("Usage: node scripts/shared-stats.mjs <poolean checkout> [--check]")
  process.exit(2)
}
const out = path.resolve(dir, "shared/stats")
// Import paths only, plus one guard: the classic layer reads four saved toggles from browser storage as it loads, which a phone does
// not have, so those reads become optional (the defaults are the same as Intel's).
const rewrite = (s) =>
  s
    .replace(/from "@\/lib\/([a-zA-Z-]+)"/g, 'from "./$1"')
    .replace(/from "\.\/([a-zA-Z-]+)\.ts"/g, 'from "./$1"') // vite.config.ts needs the ending in the files it reads
    .replace(/from "@\/data\/([a-zA-Z-]+\.json)"/g, 'from "./data/$1"')
    .replace(/^(let [A-Za-z]+ = )localStorage\.getItem\(/gm, "$1globalThis.localStorage?.getItem(")
const pairs = [
  ...FILES.map((f) => [path.join(root, "src/lib", f + ".ts"), path.join(out, f + ".ts"), true]),
  ...DATA.map((f) => [path.join(root, "src/data", f), path.join(out, "data", f), false]),
]
let differ = 0
for (const [from, to, code] of pairs) {
  const want = code ? rewrite(fs.readFileSync(from, "utf8")) : fs.readFileSync(from, "utf8")
  const have = fs.existsSync(to) ? fs.readFileSync(to, "utf8") : null
  if (want === have) continue
  differ++
  if (check) console.log("differs:", path.relative(dir, to))
  else {
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, want)
    console.log("wrote", path.relative(dir, to))
  }
}
if (check && differ) process.exit(1)
console.log(differ ? `${differ} file${differ === 1 ? "" : "s"} ${check ? "differ" : "copied"}` : "Poolean's shared/stats matches Intel's")
