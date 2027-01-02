import type { SupabaseClient } from "@supabase/supabase-js"
import { readChallenge, type Challenge } from "@/lib/challengeCore"
import { deviceKey } from "@/lib/deviceKey"
import type { GoalKind } from "@/lib/goalDefs"

// Challenges' loading and saving (supabase/challenges.sql). The kinds, the score and the wording are in challengeCore.ts.
/** Every challenge waiting or accepted, every summer's: the finished ones are the record. */
export async function loadChallenges(client: SupabaseClient): Promise<Challenge[] | null> {
  const { data, error } = await client.from("challenges").select("id,season,from_player,to_player,kind,status,starts,created_at").in("status", ["open", "accepted"])
  return error || !data ? null : data.map(readChallenge).filter((c): c is Challenge => c !== null)
}

export async function sendChallenge(client: SupabaseClient, season: string, from: string, to: string, kind: GoalKind): Promise<string> {
  const { data, error } = await client.rpc("send_challenge", { p_season: season, p_from: from, p_to: to, p_kind: kind, p_secret: deviceKey() })
  return error ? "no" : String(data)
}

export async function answerChallenge(client: SupabaseClient, id: string, action: "accept" | "decline" | "withdraw" | "end"): Promise<boolean> {
  const { data, error } = await client.rpc("answer_challenge", { p_id: id, p_action: action, p_secret: deviceKey() })
  return !error && data === true
}
