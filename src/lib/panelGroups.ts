// Panels that show the same kind of thing are combined into one panel with a tab for each, so the Leaderboard and Player
// pages are shorter and nothing repeats. Groups are config only: every member keeps its own maths and markup.
export interface GroupDef {
  id: string
  title: string
  home: string // the section the group sits in
  members: [title: string, label: string][]
  editorOnly?: boolean // tuning views that visitors do not need
}

// Tabs in each group run most to least important, so the first one is the one worth opening.
// A panel belongs with the side of the ball it measures: offense next to offense, defense in Defense.
// A panel that repeats another is dropped. The self-inflicted bars say what How the ball gets lost says, and
// Season Timeline retells Season Recap and Upset Tracker in order.
// Player page panels left out because a newer card answers the same question: "Who makes <name> better" (Teammates.tsx) shows each
// teammate's lift, the passes between them and their record together, leaned for small samples (2026-11-28).
// "Turnover Mix": How <name> loses the ball, on the same tab, has the kinds and the film (2026-12-31).
// "Self-Creation": cut 2026-12-31 with the Stats page's chart of it; Points recipe splits each player's points into on their own and off a pass.
export const PLAYER_DROP = new Set(["Teammate Synergy (With/Without)", "Turnover Mix", "Self-Creation"])
// "Defender-Quality-Adjusted Offense" dropped 2026-12-21: Scoring when guarded's Adjusted column answers it from one fit of every shooter and
// defender, not contested make rates against the defenders' average.
export const LEADERBOARD_DROP = new Set(["Season Timeline", "Self-Inflicted vs. Forced Turnover Rate", "Defender-Quality-Adjusted Offense",
  // Replaced by charts 2026-12-30: Who takes on the most (DefenseLoad.tsx), Shot types (ShotGrid.tsx) and the bars in How the ball gets lost
  // (TurnoverKinds.tsx, for both turnover tables). Two-Way rank over the season went with them: two dates of flat lines, and Form says it better.
  "Defensive Load", "Shot Type Efficiency", "Turnover Type Breakdown", "Turnover Type Mix", "Two-Way/G Rank Over the Season",
  // Replaced 2026-12-31: Shot distance and Shot distance against (DistanceGrid.tsx), What a shot is worth by distance (ShotCurve.tsx), and
  // the comebacks, which are a view of Lead tracker.
  "Shot Distance", "Defensive Shot Distance", "TS% by Shot Distance", "Comeback Tracker",
  // Replaced later the same day: Which end is better? (Direction.tsx) and Second chances (SecondChances.tsx).
  "Shooting & Wins by Direction", "Second-Chance Conversion",
  // Cut 2026-12-31 (asked): the first took a make rate from a true shooting rate, so nearly everyone read as above expected, and Who stops
  // whom answers it from one fit. Scoring when guarded shows open shots beside guarded ones, so Wide open said nothing new.
  "Shooter-Quality-Adjusted Defense", "Wide-Open Shooting",
  // The last seven plain tables, redrawn 2026-12-31 (TableCharts.tsx); the turnover share joined How the ball gets lost.
  "Shot-Making Added (xPTS)", "Out-of-Bounds Misses", "Self-Creation Full Accounting", "TOV Recomputed", "Contest Level & Defensive Engagement",
  "Opportunity-Adjusted Rebounding", "Teammate Context",
  // Cut 2026-12-31 (asked): Who passes to whom shows every pass, and Every game as a dot shows who is the same every game.
  "Assist Connections", "Consistency"])

export const LEADERBOARD_GROUPS: GroupDef[] = [
  { id: "recaps", title: "Recaps", home: "media", members: [["Season Recap", "Season"], ["Party Recap", "Party night"], ["Upset Tracker", "Upsets"]] },
  { id: "awards", title: "Awards", home: "media", members: [["Award Race", "Race"], ["Trophy Case", "Trophies"], ["Awards vs. Stats", "Votes and stats"]] },
  { id: "games-clips", title: "Games and clips", home: "media", members: [["Best & Worst Individual Games", "Best games"], ["Highlights & Lowlights (League)", "Clips"], ["Play Search", "Search plays"]] },
  { id: "rivalries", title: "Rivalries", home: "matchups", members: [["Rivalries", "Superlatives"], ["Head to Head", "Pick two"], ["Real Rivalry Matrix", "Matrix"]] },
  { id: "passing", title: "Passing", home: "passing", members: [["League Passing Chemistry Grid", "Grid"], ["Passing Chemistry: Pair Detail", "Pair detail"]] },
  { id: "rebounding", title: "Rebounding", home: "rebounding", members: [["Opportunity-Adjusted Rebounding", "Per chance"], ["Rebound Battle Record", "Record"], ["Rebound Battle Head-to-Head", "Head to head"]] },
  { id: "grids", title: "Matchups and teammates", home: "matchups", members: [["Teammate Lift Matrix", "Teammate lift"], ["Head-to-Head Matchup Grid", "Scorer vs defender"]] },
  { id: "shot-mix", title: "Shot mix", home: "shooting", members: [["Shot Types: Open vs. Contested", "Open or guarded"], ["Wide-Open Shooting", "Wide open"], ["Deep Shot Check", "Deep shots"], ["Is the Move Working?", "The move"]] },
  { id: "shooting-trends", title: "Shooting trends", home: "shooting", members: [["Shot-Making Added (xPTS)", "Shot-making"], ["League Shot Heatmap", "Heatmap"], ["League TS% Over Time", "TS over time"], ["Shot-Making Added, Cumulative Over the Season", "Shot-making over time"], ["Shooting & Wins by Direction", "By direction"]] },
  { id: "shape", title: "Player shape", home: "comparison", members: [["Two-Way Quadrant", "Offense vs defense"], ["Stat Strengths", "Strengths"], ["Volume vs. Efficiency", "Volume vs efficiency"]] },
  { id: "season", title: "Over the season", home: "comparison", members: [["Power Ranking vs. Performance", "Power vs play"], ["Closed Seasons in This App (League)", "Closed seasons"]] },
  { id: "turnovers", title: "Turnovers", home: "passing", members: [["TOV Recomputed", "TOV%"], ["Forced Turnover Credit", "Forced credit"], ["Turnover Type vs. Shot Type", "Vs shot type"], ["Turnover Type Over Time", "Over time"], ["Out-of-Bounds Misses", "Out of bounds"]] },
  { id: "close", title: "Close games", home: "winning", members: [["Close-Game Shooting", "Shooting"], ["Game-Winning Buckets", "Game winners"]] },
  { id: "second", title: "Second chances", home: "rebounding", members: [["Second-Chance Conversion", "Conversion"], ["Points off Takeaways", "Takeaways"]] },
  { id: "defense", title: "Defense", home: "defense", members: [["Beat Rate", "Beat rate"], ["Matchup Record", "Matchups"], ["Shooter-Quality-Adjusted Defense", "Adjusted defense"], ["Contest Level & Defensive Engagement", "Contests"], ["Close-Game Defense", "Close games"], ["Second-Chance Points Allowed", "Second chances allowed"]] },
  { id: "dev", title: "Developer views", home: "style", editorOnly: true, members: [["Calibrated Thresholds", "Thresholds"], ["Win Shares Model (beta)", "Win shares model"]] },
]

export const PLAYER_GROUPS: GroupDef[] = [
  { id: "old-site", title: "Old site history", home: "overview", members: [["Old Site Awards", "Awards"], ["Power Rankings", "Power ranking"], ["Old Site Seasons", "Seasons"], ["Milestones", "Milestones"], ["Real Game Record", "Record"], ["Real Partners & Matchups", "Partners"], ["Streaks", "Streaks"], ["Attendance Streak", "Attendance"]] },
  { id: "tips", title: "Tips", home: "overview", members: [["Personalized Tips", "Tips"], ["Areas to Work On", "Room to grow"]] },
  { id: "shot-maps", title: "Shot maps", home: "shooting", members: [["Shot Chart", "Chart"], ["Shot Heatmap", "Heatmap"], ["Shot Arc", "Arc"]] },
  { id: "shot-creation", title: "Shot creation", home: "shooting", members: [["Shot Types", "Shot types"], ["Resistance Faced & Shot-Making Added", "Resistance"], ["Shooting by Direction", "Direction"]] },
  { id: "defense", title: "Defense", home: "defense", members: [["Defensive Load", "Load"], ["Contest Quality & Engagement", "Contests"], ["Defensive Heatmap", "Heatmap"]] },
  { id: "passing", title: "Passing and turnovers", home: "passing", members: [["Passing Quality & Volume", "Passing"], ["Turnover Mix", "Turnovers"], ["Assisted By", "Assisted by"]] },
  { id: "head-to-head", title: "Head to head", home: "matchups", members: [["Notable Matchups", "Notable"], ["Head-to-Head: As Scorer", "As scorer"], ["Head-to-Head: As Defender", "As defender"], ["Offensive Matchup Difficulty", "Offense difficulty"], ["Defensive Matchup Difficulty", "Defense difficulty"]] },
  { id: "teammates", title: "Teammates", home: "team", members: [["Teammate Synergy (With/Without)", "With and without"], ["Teammate Quality", "Quality"]] },
  { id: "trends", title: "Trends", home: "trends", members: [["Two-Way Trend", "Two-way"], ["Stat Trend", "Stats"], ["Closed Seasons in This App", "Closed seasons"]] },
  { id: "videos", title: "Session videos", home: "media", members: [["Session Videos", "Videos"], ["Broken Session Video Links", "Broken links"]] },
]

export interface Placed<T> {
  order: number
  item?: T // a panel left on its own
  group?: GroupDef
  members?: { title: string; label: string; item: T }[]
}

// Lays the panels out by section: grouped ones become one entry at the group's home section and the earliest member's
// position, the rest keep their own section and order. A group with one panel present is a plain panel at that home.
export function arrange<T extends { title: string; section: string; order: number }>(specs: T[], groups: GroupDef[], opts: { drop?: Set<string>; editor?: boolean } = {}): Map<string, Placed<T>[]> {
  const live = specs.filter((s) => !opts.drop?.has(s.title))
  const byTitle = new Map(live.map((s) => [s.title, s]))
  const used = new Set<string>()
  const out = new Map<string, Placed<T>[]>()
  const put = (section: string, p: Placed<T>) => out.set(section, [...(out.get(section) ?? []), p])
  for (const g of groups) {
    if (g.editorOnly && !opts.editor) {
      for (const [t] of g.members) used.add(t) // hidden from visitors
      continue
    }
    const members = g.members.filter(([t]) => byTitle.has(t) && !used.has(t)).map(([title, label]) => ({ title, label, item: byTitle.get(title)! }))
    if (!members.length) continue
    members.forEach((m) => used.add(m.title))
    // One left (the others are hidden for now): a plain panel, but at the group's home, which is where Jump looks and always has a tab.
    if (members.length === 1) {
      put(g.home, { order: members[0].item.order, item: members[0].item })
      continue
    }
    put(g.home, { order: Math.min(...members.map((m) => m.item.order)), group: g, members })
  }
  for (const s of live) if (!used.has(s.title)) put(s.section, { order: s.order, item: s })
  for (const list of out.values()) list.sort((a, b) => a.order - b.order)
  return out
}

// Where a panel now lives, for search and jump: its group when it has one.
export function placeOf(title: string, groups: GroupDef[]): GroupDef | undefined {
  return groups.find((g) => g.members.some(([t]) => t === title))
}
