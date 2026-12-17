import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import { backtestPick } from "@/lib/matchup"
import { favoriteOf, winnerOf, type Side } from "@/lib/scorecard"
import type { PooleanState } from "@/lib/types"

// Pick'em: friends call the winner of a game before it starts. Votes live in their own table (supabase/pickem.sql),
// separate from the league data, so voting never needs the editor.
export interface Vote {
  gameId: string
  voter: string // a player id
  pick: Side
}

export async function loadVotes(client: SupabaseClient): Promise<Vote[]> {
  const { data, error } = await client.from("pickem_votes").select("game_id,voter,pick")
  if (error || !data) return []
  return data.map((r) => ({ gameId: String(r.game_id), voter: String(r.voter), pick: r.pick === "B" ? "B" : "A" }))
}

// False when the vote could not be saved, including a vote another phone already made for this person.
export async function castVote(client: SupabaseClient, gameId: string, voter: string, pick: Side): Promise<boolean> {
  const { data, error } = await client.rpc("cast_pickem_vote", { p_game_id: gameId, p_voter: voter, p_pick: pick, p_key: deviceKey() })
  return !error && data === true
}

// A game can be voted on until it has a score: a planned game until it is played, and a live game (how most games start on a night: teams
// are picked and it goes live at once) until the first basket.
export const liveOpenForVotes = (g: PooleanState["games"][number]) =>
  !!g.liveInProgress && !g.test && [...(g.liveScores ?? []), ...(g.scorekeeperScores ?? [])].length === 0 && g.teamA.length > 0 && g.teamB.length > 0
export function openForVotes(state: PooleanState): PooleanState["games"] {
  return state.games.filter((g) => liveOpenForVotes(g) || (!g.liveInProgress && !winnerOf(g) && g.teamA.length > 0 && g.teamB.length > 0 && !(g.scoringEvents.length > 0)))
}

export interface PickemRow {
  voter: string
  right: number
  total: number
  odds: number // the odds' right calls on the same games
  beat: number // games they called right that the odds called wrong
}

// Everyone's record on finished games, and the odds' call on those same games (the saved pick, or the backtest call): overall, and on each
// person's own games, with the games they called right that the odds called wrong.
function oddsPick(g: PooleanState["games"][number]): Side | null {
  if (g.prediction) return favoriteOf(g)
  const pA = backtestPick(g)
  return pA === undefined || pA === 0.5 ? null : pA > 0.5 ? "A" : "B"
}
export function pickemStandings(state: PooleanState, votes: Vote[]) {
  const byGame = new Map(state.games.map((g) => [g.id, g]))
  const rows = new Map<string, PickemRow>()
  const voted = new Set<string>()
  const picks = new Map<string, Side | null>()
  const pickOf = (g: PooleanState["games"][number]) => {
    if (!picks.has(g.id)) picks.set(g.id, oddsPick(g))
    return picks.get(g.id)!
  }
  for (const v of votes) {
    const g = byGame.get(v.gameId)
    const winner = g && winnerOf(g)
    if (!g || !winner) continue
    voted.add(g.id)
    const r = rows.get(v.voter) ?? { voter: v.voter, right: 0, total: 0, odds: 0, beat: 0 }
    const fav = pickOf(g)
    r.total++
    if (v.pick === winner) r.right++
    if (fav === winner) r.odds++
    else if (v.pick === winner) r.beat++
    rows.set(v.voter, r)
  }
  const model = { right: 0, total: 0 }
  for (const id of voted) {
    const g = byGame.get(id)!
    const fav = pickOf(g)
    if (!fav) continue
    model.total++
    if (fav === winnerOf(g)) model.right++
  }
  const sorted = [...rows.values()].sort((a, b) => b.right - a.right || b.right / b.total - a.right / a.total || b.total - a.total)
  return { rows: sorted, model }
}
