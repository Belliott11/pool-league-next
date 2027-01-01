import type { PooleanState } from "./types.ts"

// Closing one season and starting the next. It only records dates: the season that ends goes into `seasonHistory` with its name, and the
// new one starts on `date`. Every game, player, recording (`masterVideos`, the shared videos all clips play from), label and setting is
// kept. Season panels then follow the new season (borrowing the latest games from before it until it has 15 of its own, see season.ts),
// and records and the Hall of Fame stay all-time.
export function startNewSeason(state: PooleanState, date: string, label?: string): PooleanState {
  const name = (label ?? "").trim() || suggestSeasonName(state, date)
  // The saved headlines about the season go with it, so nobody reads last summer's as this summer's; the editor's page saves new ones.
  const { nights } = state.publishedStories ?? {}
  return {
    ...state,
    ...(state.publishedStories ? { publishedStories: nights ? { nights } : {} } : {}),
    seasonHistory: [...(state.seasonHistory ?? []), { label: name, startedAt: state.currentSeasonStartedAt ?? null, endedAt: date }],
    currentSeasonStartedAt: date,
    // The ending season's teams stop counting games from the new season on (their standings are kept for the Hall of Fame). Teams set up
    // for the new season (starting on or after it) are left open.
    ...(state.seasonTeamSets?.length ? { seasonTeamSets: state.seasonTeamSets.map((t) => (t.to || t.from >= date ? t : { ...t, to: date, label: t.label ?? name })) } : {}),
  }
}

// "Summer 2026": the year of the latest game before the new season (the league plays in summer).
export function suggestSeasonName(state: PooleanState, date: string): string {
  const last = state.games.map((g) => g.date || "").filter((d) => d && d < date).sort().at(-1)
  return `Summer ${(last ?? date).slice(0, 4)}`
}

const finished = (g: PooleanState["games"][number]) => !g.test && !g.liveInProgress && !!g.date && (!!g.winner || (g.scoringEvents ?? []).length > 0)

// The new season starts by itself (asked 2027-01-01) with the first finished game of a later summer, on that game's date. Both sites lay
// this over the league data as they read it, and the editor's next change saves it. A test game, one still being played or one dated
// past tomorrow starts nothing. A season already started by hand with no game yet is this one.
export function startedByItself(state: PooleanState, today = new Date().toLocaleDateString("en-CA")): PooleanState {
  const limit = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const dates = state.games.filter((g) => finished(g) && g.date <= limit).map((g) => g.date).sort()
  let next = state
  for (const date of dates) {
    const since = next.currentSeasonStartedAt ?? ""
    const last = dates.filter((d) => d >= since && d < date).at(-1)
    if (last && last.slice(0, 4) < date.slice(0, 4)) next = startNewSeason(next, date)
  }
  return next
}

// Opening night has come (or passed) and its season has no game yet, so nothing has started it.
export function seasonDue(state: PooleanState, today = new Date().toLocaleDateString("en-CA")): string | null {
  const open = state.openingNight?.date
  if (!open || open > today) return null
  return (state.currentSeasonStartedAt ?? "") >= open ? null : open
}
