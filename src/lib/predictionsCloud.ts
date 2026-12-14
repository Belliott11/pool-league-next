import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import type { Entry, Picks } from "@/lib/predictions"

// Reading and saving preseason predictions (supabase/predictions.sql). The scoring is in predictions.ts.
export async function loadPredictions(client: SupabaseClient, season: string): Promise<Entry[]> {
  const { data, error } = await client.from("season_predictions").select("voter,picks").eq("season", season)
  if (error || !data) return []
  return data.map((r) => ({ voter: String(r.voter), picks: (r.picks ?? {}) as Picks }))
}

// Every season's entries, for scoring past seasons.
export async function loadAllPredictions(client: SupabaseClient): Promise<(Entry & { season: string })[]> {
  const { data, error } = await client.from("season_predictions").select("season,voter,picks")
  if (error || !data) return []
  return data.map((r) => ({ season: String(r.season), voter: String(r.voter), picks: (r.picks ?? {}) as Picks }))
}

// False when the picks could not be saved, including picks another phone already made for this person (see deviceKey).
export async function savePrediction(client: SupabaseClient, season: string, voter: string, picks: Picks): Promise<boolean> {
  const { data, error } = await client.rpc("save_season_prediction", { p_season: season, p_voter: voter, p_picks: picks, p_key: deviceKey() })
  return !error && data === true
}
