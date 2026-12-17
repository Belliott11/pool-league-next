import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import type { FantasyPick } from "@/lib/fantasy"
import { keepFantasy, previewOn, previewSaves } from "@/lib/preview"

// Loading and saving weekly fantasy picks (supabase/fantasy.sql, save_fantasy_pick). Kept apart from fantasy.ts so the scoring stays free of
// the database and the phone's key, like betsCloud.ts.

export async function loadFantasy(client: SupabaseClient): Promise<FantasyPick[]> {
  if (previewOn()) return previewSaves().fantasy // the preview of hidden features keeps picks on the phone (preview.ts)
  const { data, error } = await client.from("fantasy_picks").select("week,voter,players")
  if (error || !data) return []
  return data
    .filter((r) => Array.isArray(r.players))
    .map((r) => ({ week: String(r.week), voter: String(r.voter), players: (r.players as unknown[]).map(String) }))
}

export async function saveFantasy(client: SupabaseClient, pick: FantasyPick): Promise<boolean> {
  if (previewOn()) {
    keepFantasy(pick)
    return true
  }
  const { data, error } = await client.rpc("save_fantasy_pick", { p_week: pick.week, p_voter: pick.voter, p_players: pick.players, p_secret: deviceKey() })
  return !error && data === true
}
