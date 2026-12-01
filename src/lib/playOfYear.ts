import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"
import type { PotyVote } from "@/lib/playOfYearCore"

// Play of the Year's saving and loading (supabase/poty.sql). The bracket, its rounds and its winners are in playOfYearCore.ts.
export * from "@/lib/playOfYearCore"

// Database side (supabase/poty.sql).

export async function loadPoty(client: SupabaseClient, bracketId?: string): Promise<PotyVote[]> {
  let q = client.from("poty_votes").select("bracket,match,pick,owner_hash")
  if (bracketId) q = q.eq("bracket", bracketId)
  const { data, error } = await q
  if (error || !data) return []
  return data.map((r) => ({ bracket: String(r.bracket), match: String(r.match), pick: String(r.pick), owner: String(r.owner_hash) }))
}

export async function castPoty(client: SupabaseClient, bracketId: string, match: string, pick: string): Promise<boolean> {
  const { data, error } = await client.rpc("cast_poty_vote", { p_bracket: bracketId, p_match: match, p_pick: pick, p_key: deviceKey() })
  return !error && data === true
}

// This phone's owner hash, to find its own votes among everyone's.
export async function myOwner(): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(deviceKey()))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("")
}

