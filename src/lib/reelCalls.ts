import { scoreLine } from "@/lib/announcer"
import type { Clip } from "@/lib/clips"
import { playByPlay } from "@/lib/playByPlay"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// The commentary over a reel's play (the night in 60 seconds, scripts/cut-clips.mjs): the play-by-play line the game video already shows
// (playByPlay.ts, worded by playWords.ts: "Zach hits a 3 off Ben's pass after getting past Ian.") and, after a basket, the score the
// Announcer would call ("Team A leads 9 to 7."). The basket that ends a game says so. A play the log does not hold (an editor's
// highlight) gets what and who, the same as its caption.
export const NEAR = 2.5 // seconds between the clip's moment and a logged play for the line to be that play's

export function playCall(state: PooleanState, c: Clip): string {
  const g = state.games.find((x) => x.id === c.gameId)
  const fallback = `${c.kind === "marked" ? "Highlight" : c.label}, ${playerName(state, c.playerId)}.`
  if (!g) return fallback
  const name = (pid: string) => playerName(state, pid)
  const lines = playByPlay(g, name)
  let line = null as (typeof lines)[number] | null
  for (const l of lines) if (Math.abs(l.t - c.time) <= NEAR && (!line || Math.abs(l.t - c.time) < Math.abs(line.t - c.time))) line = l
  if (!line) return fallback
  if (!line.good) return line.text
  // The score once this basket is in: every make up to and including it.
  let a = 0, b = 0
  for (const e of g.scoringEvents ?? []) {
    if (e.made === false || e.videoTime == null || e.videoTime > line.t) continue
    if (g.teamA.includes(e.scorerId)) a += e.points
    else if (g.teamB.includes(e.scorerId)) b += e.points
  }
  const makes = (g.scoringEvents ?? []).filter((e) => e.made !== false && e.videoTime != null)
  const last = makes.length > 0 && Math.max(...makes.map((e) => e.videoTime!)) === line.t
  if (last && a !== b) return `${line.text} That's the game, ${Math.max(a, b)} to ${Math.min(a, b)}.`
  return `${line.text} ${scoreLine(a, b)}`
}

/** What the voice says over the title card and the end card. */
export const nightOpen = (date: string) => `${new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}, in sixty seconds.`
export const nightClose = "That's the night. Every play is at intel dot poolean dot net."
