import { test } from "vitest"
import fs from "node:fs"
import path from "node:path"

// Writes the answers Poolean's shared/stats has to match (scripts/shared-stats.mjs). Only runs with SHARED_STATS_DIR set to a Poolean
// checkout; the league itself is built by Poolean's fixture, so both repos compute on exactly the same games.
const dir = process.env.SHARED_STATS_DIR
test.skipIf(!dir)("write the expected answers for Poolean's shared/stats", async () => {
  const mem: Record<string, string> = {}
  ;(globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] } }
  const fixtures = path.resolve(dir!, "scripts/tests/fixtures")
  const { league } = await import(/* @vite-ignore */ path.join(fixtures, "shared-stats-league.mjs"))
  const state = league()
  const { setSeasonStart, setAppGames, predictRealMatchup } = await import("@/lib/matchup")
  const { setPaceGames } = await import("@/lib/per")
  const { setFilmedGames } = await import("@/lib/filters")
  const { computeLeaderboard } = await import("@/lib/stats")
  const { pointsAdded } = await import("@/lib/epa")
  const { winChancePlays } = await import("@/lib/wpaPlays")
  const { taleOfTheTape, bestAgainst } = await import("@/lib/debate")
  const { headToHead, pairRecord, mostMetPair } = await import("@/lib/headToHead")
  const hof = await import("@/lib/hallOfFame")
  const { recordBook } = await import("@/lib/records")
  const { rivalries } = await import("@/lib/rivalries")
  const { dramaRanking } = await import("@/lib/drama")
  const { reviewTally } = await import("@/lib/reviews")
  const { champions } = await import("@/lib/seasonTeams")
  const { pastSeasonAwards } = await import("@/lib/pastAwards")
  const { dreamMatchup } = await import("@/lib/dreamMatchup")
  const { awardRace } = await import("@/lib/awardRace")
  const sp = await import("@/lib/seasonPreview")
  const { leagueMomentum } = await import("@/lib/momentum")
  const { defenseTable } = await import("@/lib/playerDefense")
  const ot = await import("@/lib/oddsTimeline")
  const nr = await import("@/lib/nightRecap")
  const fr = await import("@/lib/filmRoom")
  const { replaySteps } = await import("@/lib/replay")
  const { shotVolume } = await import("@/lib/shotVolume")
  const { guardedShooting } = await import("@/lib/guardedShooting")
  const { turnoverKinds } = await import("@/lib/turnoverKinds")
  const { shotQuality } = await import("@/lib/shotQuality")
  const { trioBoard, leagueResults } = await import("@/lib/trios")
  const { lineupLab } = await import("@/lib/lineupLab")
  const { netRating, holdOut } = await import("@/lib/netRating")
  const { statSignal } = await import("@/lib/statSignal")
  const { tripPace } = await import("@/lib/tripPace")
  const { tripFlow } = await import("@/lib/tripFlow")
  const { passWeb } = await import("@/lib/passWeb")
  const { bounceBack } = await import("@/lib/bounceBack")
  const { winRace } = await import("@/lib/winRace")
  const { pointsRecipe } = await import("@/lib/pointsRecipe")
  const { partnerGrid } = await import("@/lib/partnerGrid")
  const { mixBoard } = await import("@/lib/shotMix")
  const { defenseMap } = await import("@/lib/defenseMap")
  const tableCharts = await import("@/lib/tableCharts")
  const { roleMap } = await import("@/lib/roleMap")
  const { passMap } = await import("@/lib/passMap")
  const { leadTracker } = await import("@/lib/leadTracker")
  const { hotCold } = await import("@/lib/hotCold")
  const { heartbeats } = await import("@/lib/heartbeat")
  const { resultStrip } = await import("@/lib/resultStrip")
  const { rankLadder } = await import("@/lib/rankLadder")
  const { ridingOn } = await import("@/lib/ridingOn")
  const { defenseLoad } = await import("@/lib/defenseLoad")
  const { shotGrid } = await import("@/lib/shotGrid")
  const { distanceGrid } = await import("@/lib/distanceGrid")
  const { shotCurve } = await import("@/lib/shotCurve")
  const { deservedScore } = await import("@/lib/deservedScore")
  const { waterfall } = await import("@/lib/waterfall")
  const { scoreMap } = await import("@/lib/scoreMap")
  const { turnout } = await import("@/lib/turnout")
  const { takeaways } = await import("@/lib/takeaways")
  const { pointShare } = await import("@/lib/pointShare")
  const { gameDots } = await import("@/lib/gameDots")
  const { oddsRace, oddsWords } = await import("@/lib/oddsRace")
  const { spotOwners } = await import("@/lib/spotOwners")
  const { pointsRun, pointsRunWords } = await import("@/lib/pointsRun")
  const { rankRace } = await import("@/lib/rankRace")
  const { beatGrid } = await import("@/lib/beatGrid")
  const { tugOfWar, tugWords } = await import("@/lib/tugOfWar")
  const { oddsPace, pace, tugPace, winsPace } = await import("@/lib/lastSummer")
  const { nightTeams } = await import("@/lib/nightTeams")
  const { shotSheet } = await import("@/lib/shotSheet")
  const { playerShapes } = await import("@/lib/playerShape")
  const { styleMap, styleWords } = await import("@/lib/styleMap")
  const bt = await import("@/lib/bets")
  const stm = await import("@/lib/seasonTeams")
  const to = await import("@/lib/titleOdds")
  const dl = await import("@/lib/draftLottery")
  const ri = await import("@/lib/ruleIdeas")
  const rt = await import("@/lib/ruleTrials")
  const { guardPlan } = await import("@/lib/guardPlan")
  const gp = await import("@/lib/gameplan")
  const { planCheck } = await import("@/lib/planCheck")
  const wr = await import("@/lib/wrapped")
  const ms = await import("@/lib/milestones")
  const { fatigue } = await import("@/lib/fatigue")
  const { evenLists } = await import("@/lib/evenTeams")
  const { callFor } = await import("@/lib/announcer")
  const { parseCall } = await import("@/lib/voiceScore")
  const goalMod = await import("@/lib/goalDefs")
  const pred = await import("@/lib/predictions")
  const answers = await import("@/lib/statAnswers")
  const preview = await import("@/lib/gamePreview")
  const poty = await import("@/lib/playOfYearCore")
  const { schedule } = await import("@/lib/schedule")
  const sc = await import("@/lib/shotChoice")
  const { weatherGame } = await import("@/lib/weatherGame")
  const { ruleImpact } = await import("@/lib/ruleImpact")
  const { fatigue: dayLoad } = await import("@/lib/dayLoad")
  const { calibration } = await import("@/lib/calibration")
  const { formVsRead } = await import("@/lib/formTeams")
  const { realSeasonsInOrder } = await import("@/lib/real")
  const { nightGrades, nightsOf, nightReport } = await import("@/lib/nightReport")
  const { ballRates } = await import("@/lib/liveBall")
  const { gameDrama } = await import("@/lib/drama")
  const { gameMomentum } = await import("@/lib/momentum")
  const { teammateFit } = await import("@/lib/teammates")
  const rb = await import("@/lib/rankBoard")
  const { currentForm } = await import("@/lib/form")
  const { improving } = await import("@/lib/improving")
  const { advancedReads } = await import("@/lib/advancedReads")
  const ins = await import("@/lib/insight")
  setSeasonStart(null)
  setAppGames(state.games)
  setPaceGames(state.games)
  setFilmedGames(state.games.length)
  // The classic layer (legacy-core.ts), synced the way App syncs it, for the full stat table.
  const { syncLegacy } = await import("@/lib/legacy")
  const { DEFAULT_TOGGLES } = await import("@/lib/toggles")
  const legacy = await import("@/lib/legacy-core")
  const { playerGlance } = await import("@/lib/playerGlance")
  syncLegacy(state, DEFAULT_TOGGLES)
  const classicRows = JSON.parse(JSON.stringify(legacy.computeLeaderboard()))
  const classicShown = (legacy.LEADERBOARD_COLUMNS as { key: string; accessor: (r: unknown) => unknown; display?: (r: unknown) => string }[]).map((c) => [c.key, legacy.computeLeaderboard().map((r: unknown) => (c.display ? c.display(r) : String(c.accessor(r))))])
  // The classic table panels (TABLE_PANELS), every row as shown, cell by cell.
  const tablesShown = Object.fromEntries((legacy.TABLE_PANELS as { title: string; columns: { accessor: (r: unknown) => unknown; display?: (r: unknown) => string }[]; rows: () => unknown[] }[]).map((p) => [p.title, (p.rows() ?? []).map((r) => p.columns.map((c) => (c.display ? c.display(r) : String(c.accessor(r)))))]))
  // The classic chart panels (Comebacks, Assist connections, Passing chemistry, the SVG charts, Stat strengths, Win shares), as the screens draw them.
  const charts = (() => {
    const lc = legacy as unknown as Record<string, (...a: unknown[]) => unknown>
    const grid = lc.computePassingChemistryGrid(lc.computeXptsCombos(), lc.computeLeagueZonePointsPerAttempt()) as { passers: { id: string }[]; scorers: { id: string }[]; cellFor: (a: string, b: string) => unknown }
    const ids = (xs: { id: string }[]) => xs.map((x) => x.id)
    return JSON.parse(JSON.stringify({
      comebacks: lc.computeComebacks(), winners: lc.computeGameWinningBuckets(), assists: lc.computeAssistConnections(),
      chemistry: { passers: ids(grid.passers), scorers: ids(grid.scorers), cells: grid.passers.map((p) => grid.scorers.map((q) => grid.cellFor(p.id, q.id))) },
      quadrant: lc.computeQuadrantData(), tsOver: lc.computeLeagueTsOverTime(), tsZone: lc.computeLeagueTsByZone(), rank: lc.computeTwoWayRankOverSeason(),
      strengths: lc.computePlayerStrengths(), winShares: lc.computeWinSharesWeights(),
    }))
  })()
  const out = {
    leaderboard: computeLeaderboard(state).map((r) => ({ ...r, player: r.player.id })),
    pointsAdded: pointsAdded(state).rows,
    winChancePlays: winChancePlays(state).rows,
    matchup: predictRealMatchup(["ben", "adam"], ["zach", "evan"]),
    matchupNew: predictRealMatchup(["p-ace", "p-eight"], ["p-two", "p-three"]),
    // Head to head ("Settle it"): the tape keeps its numbers and labels (text() is a function, so it is applied here).
    tape: (() => { const t = taleOfTheTape(state, "p-ace", "p-two"); return { ...t, rows: t.rows.map((r) => ({ ...r, text: undefined, shownA: r.a === null ? null : r.text(r.a), shownB: r.b === null ? null : r.text(r.b) })) } })(),
    best: bestAgainst(state, "p-ace", "p-two").map((g) => ({ id: g.id, game: g.game.id, line: g.line, won: g.won })),
    headToHead: (() => { const h = headToHead(state, "p-ace", "p-two"); return { ...h, meetings: h.meetings.map((m) => ({ ...m, game: m.game.id })) } })(),
    pairRecord: pairRecord("ben", "zach"),
    mostMet: mostMetPair(state),
    awardRace: awardRace(state),
    // The film room: every game's team lists, and every player's own lists, how they got beaten, and against their most-met opponent.
    film: {
      games: Object.fromEntries(state.games.map((g: { id: string }) => [g.id, fr.gameFilm(state, g.id)])),
      players: Object.fromEntries(state.players.map((p: { id: string }) => { const vs = fr.opponentsOf(state, p.id)[0]?.id ?? null; return [p.id, { film: fr.playerFilm(state, p.id, vs), beaten: fr.beatenBy(state, p.id), opponents: fr.opponentsOf(state, p.id) }] })),
    },
    // The profile's history cards: every player's milestones and the next ones up, every night report, and early or late.
    history: (() => {
      const book = ms.milestoneBook(state.games as never, realSeasonsInOrder().flatMap((x: { games: unknown[] }) => x.games) as never)
      return {
        milestones: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, { got: book.byPlayer.get(p.id) ?? [], next: ms.nextUp(book, p.id) }])),
        reports: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, nightsOf(state, p.id).map((d: string) => nightReport(state, p.id, d))])),
        fatigue: fatigue(state),
      }
    })(),
    // Before the tip, on the live screen: the guard plan and film before you play for every fixture game's teams.
    pregame: Object.fromEntries(state.games.map((g: { id: string; teamA: string[]; teamB: string[] }) => [g.id, { guard: guardPlan(state, g as never), scout: fr.scoutGame(state, [...g.teamA, ...g.teamB]) }])),
    // Gameplan: how to play everyone (from p-ace's side), everyone's own shots, what holds against anyone, and a game's opponents in order.
    // The plays behind a line are kept as how many there are.
    gameplan: JSON.parse(JSON.stringify({
      plans: gp.planned(state, "p-ace"), own: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, gp.yourShots(state, p.id)])), basics: gp.basics(state),
      tonight: Object.fromEntries(state.games.map((g: { id: string; teamA: string[]; teamB: string[] }) => [g.id, gp.opponentsTonight(state, g, g.teamA[0])])),
      // Did the plan work?, every player and filmed night.
      checks: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, nightsOf(state, p.id).map((d: string) => planCheck(state, p.id, d))])),    }, (k, v) => (k === "plays" ? v.length : v))),

    // The betting board on made-up bets over the fixture games, whole and in a window of dates (Poolean's Poker screen).
    betting: (() => {
      const gs = state.games as { id: string; date: string; teamA: string[]; teamB: string[] }[]
      const bets = gs.flatMap((g) => [
        { gameId: g.id, kind: "first" as const, key: "first", voter: "p-two", pick: g.teamA[0] },
        { gameId: g.id, kind: "live" as const, key: "0", voter: "p-three", pick: "A" },
        { gameId: g.id, kind: "live" as const, key: "2", voter: "p-ace", pick: "B" },
        { gameId: g.id, kind: "threes" as const, key: g.teamB[0], voter: "p-ace", pick: "over" },
      ])
      const props = gs.map((g) => ({ gameId: g.id, pid: g.teamA[0], voter: "p-four", pick: "under" as const }))
      const mid = [...gs.map((g) => g.date)].sort()[Math.floor(gs.length / 2)]
      return { all: bt.bettingBoard(state, props, bets), before: bt.bettingBoard(state, props, bets, { through: mid }), after: bt.bettingBoard(state, props, bets, { after: mid }) }
    })(),
    // The Rules page extras: the open questions, the ideas from the numbers, and a trial on the fixture's later nights.
    rulesPage: (() => {
      const dates = [...new Set((state.games as { date: string }[]).map((g) => g.date))].sort()
      const trial = { id: "t1", name: "Test trial", detail: "x", dates: dates.slice(Math.floor(dates.length / 2)) }
      const withTrial = { ...state, ruleTrials: [trial] } as never
      return { gaps: ri.ruleGaps(state), ideas: ri.ruleIdeas(state), forAdam: ri.rulesForAdam(state), trial: rt.trialResult(withTrial, trial) }
    })(),
    // Season teams on a made-up set over the fixture: standings, title odds, team strength and a lottery's shown picks.
    seasonTeams: (() => {
      const ids = (state.players as { id: string }[]).map((p) => p.id)
      const dates = [...new Set((state.games as { date: string }[]).map((g) => g.date))].sort()
      const mk = (id: string, name: string, captain: string, members: string[]) => ({ id, name, color: "#2f7de1", captain, members })
      const set = { id: "s1", from: dates[0], nights: 6, teams: [mk("a", "Aces", ids[0], ids.filter((_, i) => i % 3 === 0)), mk("b", "Bees", ids[1], ids.filter((_, i) => i % 3 === 1)), mk("c", "Cats", ids[2], ids.filter((_, i) => i % 3 === 2))], lottery: { mode: "even" as const, balls: { a: 1, b: 1, c: 1 }, order: ["b", "c", "a"], revealed: 2, at: "2027-01-01" } }
      const withSet = { ...state, seasonTeamSets: [set] } as never
      const strength = stm.teamStrength(set as never)
      return { standings: stm.standings(withSet, set as never), odds: to.titleOdds(withSet, set as never), strength: strength ? [...strength] : null, shown: dl.shownPicks(set.lottery as never), current: stm.currentSet(withSet)?.id }
    })(),
    // Points against true shooting: every row, the league lines and each row's corner.
    shotVolume: (() => { const v = shotVolume(state); return { rows: v.rows, medianPerGame: v.medianPerGame, leagueTs: v.leagueTs, corners: v.rows.map((r) => v.corner(r)) } })(),
    guardedShooting: guardedShooting(state),
    // How the ball gets lost: the league lines and every row, plays as their ids.
    turnoverKinds: (() => { const k = turnoverKinds(state); return { total: k.total, league: k.league, rows: k.rows.map((r) => ({ ...r, plays: r.plays.map((p) => p.id) })) } })(),
    // Shot choice and shot making: every row and the league's points a shot.
    shotQuality: (() => { const q = shotQuality(state); return { rows: q.rows, league: q.league } })(),
    // Best trios over every result, at the card's minimum and at 1 game so the fixture has some.
    // Lineup lab: pairs and trios per trip, at the card's minimum and at 1 game.
    netRating: { fit: netRating(state), any: netRating(state, 1), holdOut: holdOut(state) },
    statSignal: statSignal(state),
    tripPace: tripPace(state),
    tripFlow: tripFlow(state),
    passWeb: passWeb(state),
    bounceBack: bounceBack(state),
    winRace: winRace(state),
    pointsRecipe: pointsRecipe(state),
    partnerGrid: (({ ids, cells }) => ({ ids, cells: [...cells].sort(([a], [b]) => a.localeCompare(b)) }))(partnerGrid(state)),
    shotMix: mixBoard(state),
    defenseMap: defenseMap(state),
    roleMap: roleMap(state),
    // The redrawn tables, each row's plays as a count.
    tableCharts: (({ missesOut, contests, shotMaking, boards }) => {
      const short = <T extends { plays: unknown[] }>(rows: T[]) => rows.map((r) => ({ ...r, plays: r.plays.length }))
      return { missesOut: short(missesOut(state)), contests: short(contests(state)), shotMaking: short(shotMaking(state)), boards: boards(state) }
    })(tableCharts),
    passMap: passMap(state),
    leadTracker: leadTracker(state),
    // Long lists trimmed to what tells a difference.
    hotCold: ((h) => ({ ...h, rows: h.rows.map((r) => ({ ...r, shots: r.shots.length })) }))(hotCold(state)),
    heartbeats: heartbeats(state).map((h, i) => ({ ...h, beats: i ? h.beats.length : h.beats })),
    resultStrip: resultStrip(state),
    rankLadder: rankLadder(state),
    ridingOn: ridingOn(state).map((r) => ({ ...r, plays: r.plays.slice(0, 4) })),
    defenseLoad: defenseLoad(state),
    shotGrid: shotGrid(state),
    distance: { taken: distanceGrid(state), against: distanceGrid(state, true) },
    shotCurve: shotCurve(state),
    deserved: Object.fromEntries(state.games.map((g: { id: string }) => [g.id, deservedScore(state, g as never)])),
    waterfall: pointsAdded(state).rows.map((r) => waterfall(r.perGameParts)),
    scoreMap: scoreMap(state),
    turnout: turnout(state),
    takeaways: takeaways(state),
    pointShare: pointShare(state),
    oddsRace: ((r) => r && { ...r, words: r.lines.map(oddsWords) })(oddsRace(state)),
    spotOwners: spotOwners(state),
    pointsRun: Object.fromEntries(state.games.map((g: { id: string }) => { const r = pointsRun(ot.oddsTimeline(g as never, ballRates(state)).steps); return [g.id, r && { ...r, words: pointsRunWords(r, (id) => id) }] })),
    rankRace: rankRace(),
    beatGrid: ((g) => ({ ...g, cells: [...g.cells].sort(([a], [b]) => a.localeCompare(b)) }))(beatGrid(state)),
    tugOfWar: [["ben", "zach"], ["ben", "viraj"], ["alex", "zach"]].map(([a, b]) => { const t = tugOfWar(state, a, b); return t && { ...t, words: tugWords(t, a, b) } }),
    lastSummer: [[[2, 5], [1, 2, 9]], [[-1, -2], [0, 1]], [[1, 0, 1, 2], [-1, 0]]].map(([now, then]) => { const p = pace(now, then)!; return { p, wins: winsPace("A", p, "wins", "2026"), net: winsPace("A", p, "net", "2026"), odds: oddsPace("A", p, "2026"), tug: tugPace("A", "B", now, then, "2026") } }),
    nightTeams: Object.fromEntries(["2026-07-13", "2026-08-10", ...new Set(state.games.map((g: { date: string }) => g.date))].map((d) => [d, nightTeams(state, d as string)])),
    shotSheet: shotSheet(state),
    gameDots: { points: gameDots(state, "points"), twoWay: gameDots(state, "twoWay"), added: gameDots(state, "added") },
    styleMap: ((shapes) => ({ map: styleMap(shapes), words: styleWords(shapes) }))(playerShapes(state, classicRows as never)),
    lineupLab: { pairs: lineupLab(state, 2), trios: lineupLab(state, 3), any: lineupLab(state, 2, 1).rows.slice(0, 20) },
    trios: { board: trioBoard(leagueResults(state)), any: trioBoard(leagueResults(state), 1).slice(0, 20) },
    // Replay the game: every game's shots in order with the score after each.
    replay: Object.fromEntries(state.games.map((g: { id: string }) => [g.id, replaySteps(g as never)])),
    // Season Wrapped: every player with one, and their slides (the clip is picked by the caller, so none here).
    wrapped: Object.fromEntries(wr.wrappedPlayers(state).map((id: string) => [id, wr.wrappedFor(state, id)])),
    // The night recap: every night's summary and its grades.
    nights: Object.fromEntries(nr.gameDays(state).map((d: string) => [d, { summary: nr.summarizeNight(state, d), grades: nightGrades(state, d) }])),
    // The game page: the odds basket by basket, the five biggest what-ifs, the winners' swing, drama and the run check, every game.
    games: Object.fromEntries(state.games.map((g: { id: string; winner?: string }) => {
      const t = ot.oddsTimeline(g as never, ballRates(state))
      const m = gameMomentum(g as never)
      return [g.id, { odds: { ...t, whatIfs: undefined }, whatIfs: ot.biggestWhatIfs(t), swing: ot.swingOf(g as never, (g.winner === "A" || g.winner === "B" ? g.winner : null) as never, ballRates(state)), drama: gameDrama(g as never, state), momentum: m && { ...m, game: undefined } }]
    })),
    // Player page: Who stops whom (the league's defense table) and Who makes you better, for every player.
    defense: defenseTable(state),
    fits: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, teammateFit(state, p.id)])),
    // How the numbers work: runs against chance over every filmed game (games as ids).
    momentum: (() => { const m = leagueMomentum(state); return m && { ...m, games: m.games.map((g) => ({ ...g, game: g.game.id })) } })(),
    // Season preview: every regular's row and the sentence written from it.
    preview: sp.seasonPreview(state).map((r) => ({ ...r, story: sp.storyline(r, (id: string) => state.players.find((p: { id: string }) => p.id === id)?.name ?? id), read: sp.previewRead(r.id)?.headline ?? null })),
    // Dream matchup: the chance, the read's factors and one seeded game, for an even and an uneven matchup and a replay.
    dream: [dreamMatchup(state, ["p-ace", "p-eight"], ["p-two", "p-three"]), dreamMatchup(state, ["p-ace", "p-two", "p-five"], ["p-three", "p-four"]), dreamMatchup(state, ["p-ace", "p-eight"], ["p-two", "p-three"], 2)],
    classic: { rows: classicRows, shown: classicShown, tables: tablesShown, charts },
    glance: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, playerGlance(state, p.id)])),
    // Hall of fame boards
    hall: {
      career: hof.careerTable(state, Infinity),
      bestPts: hof.bestGames(state, "pts"),
      bestTw: hof.bestGames(state, "twoWay"),
      book: recordBook(state),
      streaks: hof.longestStreaks(state),
      rivals: rivalries(state, 5, hof.oldGames()),
      drama: dramaRanking(state),
      replay: reviewTally(state.games),
      teams: champions(state),
      pastAwards: pastSeasonAwards(),
    },
    // Stats page cards: Matchups (how even, schedule), Is a 3 worth it?, Trends (tire, weather, rule change)
    tabs: (() => {
      const league = sc.leagueShooter(state)
      const rates = sc.tripRates(state)
      return {
        even: evenLists(state),
        schedule: schedule(state),
        three: { league, kinds: sc.shotKinds(state), rates, spots: sc.situations(21), players: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, sc.playerShooter(state, p.id, league)])) },
        weather: weatherGame(state),
        rule: ruleImpact(state),
        dayLoad: dayLoad(state),
        models: { calibration: calibration(state), formVsRead: formVsRead(state) },
        // The Announcer's calls: a made-up game stepped one basket at a time (to 11), a basket taken back, the end, and a game that is not live.
        // Play of the Year: a live 8-play bracket and an over-days one, voted on and closed, with the winners and the seeding.
        poty: (() => {
          const seeds = ["a1", "b2", "c3", "d4", "e5", "f6", "g7", "h8"]
          const votes = (br: string, m: string, picks: string[]) => picks.map((pick, i) => ({ bracket: br, match: m, pick, owner: "o" + i }))
          const live = { id: "pL", label: "Live", seeds, startAt: "2026-06-01T00:00:00Z", days: 3, live: true, openMatch: "r0m1", closed: ["r0m0"] } as never
          const days = { id: "pD", label: "Days", seeds, startAt: "2026-06-01T00:00:00Z", days: 3 } as never
          const vs = [...votes("pL", "r0m0", ["h8", "h8", "a1"]), ...votes("pL", "r0m1", ["d4", "e5", "e5", "d4", "d4"]), ...votes("pD", "r0m0", ["a1", "h8", "h8"]), ...votes("pD", "r1m0", ["a1", "d4"])]
          const at = new Date("2026-06-05T12:00:00Z")
          const strip = (b: ReturnType<typeof poty.bracket>) => ({ rounds: b.rounds, champion: b.champion, current: b.current })
          return { seedOrder: [poty.seedOrder(8), poty.seedOrder(16)], live: strip(poty.bracket(live, vs, at)), days: strip(poty.bracket(days, vs, at)), later: strip(poty.bracket(days, vs, new Date("2026-06-20T00:00:00Z"))), names: [0, 1, 2, 3].map((r) => poty.roundName(r, 4)), winners: poty.potyWinners({ playOfYear: [days] } as never, vs, new Date("2026-06-20T00:00:00Z")) }
        })(),
        // The game page's Teams tab: each side's recent form, the key players with their numbers, and the other games that night.
        teams: (() => {
          const rows = preview.boardOf(state)
          return Object.fromEntries(state.games.map((g: { id: string; teamA: string[]; teamB: string[] }) => {
            const key = (ids: string[]) => { const k = preview.keyPlayer(rows, ids); return k ? { id: k.player.id, two: k.twoWayPer25, pts: k.ptsPer25, gp: k.gp, wins: k.wins, losses: k.losses } : null }
            return [g.id, { a: key(g.teamA), b: key(g.teamB), form: Object.fromEntries([...g.teamA, ...g.teamB].map((id) => [id, preview.recentForm(state, id, g as never)])), others: preview.otherGamesThatNight(state, g as never).map((o: { id: string }) => o.id) }]
          }))
        })(),
        // Stat questions typed into search: each answered from the fixture league (the label, what it answers and where it goes).
        answers: Object.fromEntries(["most points in a game", "assist record", "who has the most 3s", "career rebounds", "most wins", "most games", "longest win streak", "Ben's best game", "ben record", "ann average", "most steals in a game", "nonsense words"].map((q) => [q, answers.answer(state, q).map((a: { key: string; label: string; detail: string; target: unknown }) => ({ key: a.key, label: a.label, detail: a.detail, target: a.target }))])),
        // Summer goals: every kind's progress for every player at a target near their number, over the fixture league.
        goals: (() => {
          const season = goalMod.goalSeason(state, new Date("2026-06-01"))
          return {
            season,
            progress: Object.fromEntries(state.players.map((p: { id: string }) => [p.id, goalMod.GOALS.map((d: { kind: string }) => { const base = goalMod.progress(state, { goal: d.kind as never, target: 1, player: p.id, season }); const target = base.value ? Math.max(1, Math.round(base.value)) : 3; return [d.kind, target, goalMod.progress(state, { goal: d.kind as never, target, player: p.id, season }), goalMod.lastSeason(state, d.kind as never, p.id, season)] })])),
            labels: goalMod.GOALS.map((d: { kind: string; label: (t: number) => string }) => d.label(4)),
          }
        })(),
        // Preseason predictions: the season from the fixture's middle date scored against everything before it, and two made-up entries.
        predictions: (() => {
          const dates = state.games.map((g: { date: string }) => g.date).sort()
          const from = dates[0], mid = dates[Math.floor(dates.length / 2)]
          const actual = pred.actualResults(state, mid, undefined, from)
          const ids = state.players.map((p: { id: string }) => p.id)
          const entries = [
            { voter: ids[0], picks: { mvp: actual.mvp, top3: [...actual.top3].reverse(), jumps: ids.slice(0, 3) } },
            { voter: ids[1], picks: { mvp: ids[2], dpoy: actual.dpoy, duo: actual.duo, top3: actual.top3, jumps: [ids[2], ids[2]] } },
          ]
          return { mid, actual, order: pred.actualOrder(state, from), scores: pred.scorePredictions(entries, actual), jumpPicks: pred.jumpPicks(entries), jumpers: pred.jumpers(ids, [...ids].reverse()) }
        })(),
        // Voice scoring: what people say at the pool turned into a basket, over a game with two Logans.
        voice: (() => {
          const who = [{ id: "zach", name: "Zach" }, { id: "ben", name: "Ben" }, { id: "reilly", name: "Reilly" }, { id: "lw", name: "Logan W" }, { id: "lh", name: "Logan H" }, { id: "adam", name: "Adam" }]
          return ["Zach three", "two for Ben", "Riley from deep", "Logan W and one", "Logan double you two", "Logan two", "Ben two off Adam", "Adam", "banana", "", "Tree for Zack", "free throw Reilly", "Zach to"].map((s) => parseCall(s, who))
        })(),
        announcer: (() => {
          const seq = [[2, "a"], [3, "b"], [2, "a"], [3, "a"], [2, "b"], [2, "a"], [3, "b"], [2, "a"], [2, "a"]] as [number, string][]
          const out: (string | null)[] = []
          let prev = null as ReturnType<typeof mk> | null
          function mk(n: number, live = true) {
            const used = seq.slice(0, n)
            const bs = used.map(([points, side], i) => ({ pid: side === "a" ? "ann" : "bo", points, at: i + 1 }))
            const a = used.filter(([, s]) => s === "a").reduce((x, [p]) => x + p, 0), b = used.filter(([, s]) => s === "b").reduce((x, [p]) => x + p, 0)
            return { id: "g", baskets: bs, a, b, target: 11, live }
          }
          for (let n = 0; n <= seq.length; n++) { const nx = mk(n); out.push(callFor(prev, nx, (p: string) => (p === "ann" ? "Ann" : "Bo"))); prev = nx }
          out.push(callFor(mk(5), mk(4), (p: string) => p))
          out.push(callFor(mk(3), mk(3, false), (p: string) => p))
          out.push(callFor(null, mk(2), (p: string) => p))
          return out
        })(),
      }
    })(),
    // Stats overview: the leaderboard for every stat over all time, the form rating and who's improving
    overview: {
      seasons: rb.boardSeasons(state),
      board: Object.fromEntries(rb.STATS.map((s) => [s.key, rb.rankBoard(state, s.key, "all")])),
      form: currentForm(state),
      improving: improving(state),
      reads: advancedReads(state),
      decided: { margin: ins.marginBreakdown(state), players: ins.playerBreakdowns(state), cost: ins.turnoverCost(state), created: ins.shotsCreated(state), blame: ins.passBlame(state), better: ins.betterTeam(state) },
    },
  }
  fs.writeFileSync(path.join(fixtures, "shared-stats-expected.json"), JSON.stringify(out, null, 1) + "\n")
})
