import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import { goalDef, goalSlot, type Goal, type GoalKind } from "@/lib/goalDefs"

// Summer goals' saving and loading (supabase/goals.sql). The goals themselves, their progress and their wording are in goalDefs.ts.
export * from "@/lib/goalDefs"

export async function loadGoals(client: SupabaseClient, season?: string): Promise<Goal[]> {
  let q = client.from("season_goals").select("season,player,slot,goal,target,owner_hash")
  if (season) q = q.eq("season", season)
  const { data, error } = await q
  if (error || !data) return []
  return data
    .filter((r) => goalDef(String(r.goal)) && goalSlot(r.slot) !== null)
    .map((r) => ({ season: String(r.season), player: String(r.player), slot: goalSlot(r.slot)!, goal: r.goal as GoalKind, target: Number(r.target), owner: String(r.owner_hash) }))
}

export async function saveGoal(client: SupabaseClient, season: string, player: string, slot: number, goal: GoalKind | null, target: number | null): Promise<boolean> {
  const { data, error } = await client.rpc("save_season_goal", { p_season: season, p_player: player, p_slot: slot, p_goal: goal, p_target: target, p_key: deviceKey() })
  return !error && data === true
}
