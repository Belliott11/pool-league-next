import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import type { PropPick, PropSide } from "@/lib/props"

// Loading and saving points-line picks (supabase/props.sql). Kept apart from props.ts so the lines and standings stay free of the database
// and the phone's key, and Poolean's shared copy of props.ts runs on a phone.

export async function loadProps(client: SupabaseClient, gameId?: string): Promise<PropPick[]> {
  let q = client.from("prop_picks").select("game_id,pid,voter,pick")
  if (gameId) q = q.eq("game_id", gameId)
  const { data, error } = await q
  if (error || !data) return []
  return data.map((r) => ({ gameId: String(r.game_id), pid: String(r.pid), voter: String(r.voter), pick: r.pick === "under" ? "under" : "over" }))
}

export async function castProp(client: SupabaseClient, gameId: string, pid: string, voter: string, pick: PropSide, line: number): Promise<boolean> {
  const { data, error } = await client.rpc("cast_prop_pick", { p_game_id: gameId, p_pid: pid, p_voter: voter, p_pick: pick, p_line: line, p_key: deviceKey() })
  return !error && data === true
}
