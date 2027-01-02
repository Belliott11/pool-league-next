// What a challenge alert says (asked 2027-01-02): somebody challenged you, accepted yours, or passed you. No imports: the challenge-alerts function
// runs a byte-for-byte copy (supabase/functions/challenge-alerts/challengeWords.ts), and Poolean's server has the same words in its own file
// (web/pb_hooks/challenge_alerts.js). Only names and these words ever go out, never text anybody typed.
export type NewsEvent = "sent" | "accepted" | "passed"
export const CHALLENGE_WHAT: Record<string, string> = {
  ppg: "More points a game",
  threes: "More 3s made",
  gamePts: "Bigger best game",
  ts: "Better true shooting",
  threePct: "Better from 3",
  apg: "More assists a game",
  tovpg: "Fewer turnovers a game",
  rpg: "More rebounds a game",
  stocks: "More steals and blocks a game",
  stopsPg: "More stops a game",
  twoWay: "Better Two-Way a game",
  wins: "More games won",
  winPct: "Better win rate",
}
const TITLE: Record<NewsEvent, string> = { sent: "challenges you", accepted: "accepted your challenge", passed: "passed you" }
const END: Record<NewsEvent, string> = { sent: "Tap to answer.", accepted: "It counts from today.", passed: "Tap to see the numbers." }

/** Null for a kind or event this copy does not know. */
export function challengeNews(event: string, kind: string, season: string, by: string): { title: string; body: string } | null {
  const e = event as NewsEvent
  return CHALLENGE_WHAT[kind] && TITLE[e] ? { title: `${by} ${TITLE[e]}`, body: `${CHALLENGE_WHAT[kind]} in summer ${season}. ${END[e]}` } : null
}
