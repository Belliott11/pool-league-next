import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import type { Bet, BetKind } from "@/lib/bets"
import { keepBet, previewOn, previewSaves } from "@/lib/preview"

// Loading and placing bets (supabase/bets.sql, cast_bet). Kept apart from bets.ts so the scoring stays free of the database and the
// phone's key, and Poolean's shared copy of bets.ts runs on a phone.

export async function loadBets(client: SupabaseClient, gameId?: string): Promise<Bet[]> {
  if (previewOn()) return previewSaves().bets.filter((b) => !gameId || b.gameId === gameId) // kept on the phone in preview (preview.ts)
  let q = client.from("bets").select("game_id,kind,key,voter,pick,updated_at")
  if (gameId) q = q.eq("game_id", gameId)
  const { data, error } = await q
  if (error || !data) return []
  return data
    .filter((r) => r.kind === "threes" || r.kind === "first" || r.kind === "live" || r.kind === "future")
    .map((r) => ({ gameId: String(r.game_id), kind: r.kind as BetKind, key: String(r.key), voter: String(r.voter), pick: String(r.pick), at: r.updated_at ? String(r.updated_at) : undefined }))
}

export async function castBet(client: SupabaseClient, bet: Bet): Promise<boolean> {
  if (previewOn()) {
    keepBet(bet)
    return true
  }
  const { data, error } = await client.rpc("cast_bet", { p_game_id: bet.gameId, p_kind: bet.kind, p_key: bet.key, p_voter: bet.voter, p_pick: bet.pick, p_secret: deviceKey() })
  return !error && data === true
}
