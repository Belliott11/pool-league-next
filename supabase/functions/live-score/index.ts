// Lets anyone watching run a live game, with no sign-in and no code. It can do seven things and nothing else:
//   start  a live game from players that already exist (only when no game is live)
//   add    a basket for one of the live game's players
//   undo   a basket or empty trip added this way: the one named, else the newest
//   finish the live game (their baskets count toward the final score); a test game is thrown away instead
//   review flag a moment of the live game for a second look once the recording is up ("Review that")
//   stream save the live game's YouTube live link, so everyone watching can see it and replay
//   empty  a trip that ended without a basket (a miss or a turnover), so the live odds know who has the ball
// It cannot add or remove players, edit or delete past games, or touch anything else.
// Baskets added here go in their own list on the game (scorekeeperScores), separate from the editor's, so
// the editor's app and this function can both write during a game without overwriting each other.
//
// In Supabase: Edge Functions > live-score > turn OFF "Verify JWT" (visitors are not signed in).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase itself.
import { createClient } from "npm:@supabase/supabase-js@2"
import { apply, type Body, type State } from "./apply.ts"

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } })

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS })
  if (req.method !== "POST") return json({ error: "Use POST." }, 405)

  let body: Body
  try {
    body = await req.json()
  } catch {
    return json({ error: "Bad request." }, 400)
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

  // Read, change, and write back only if nobody else wrote in between; otherwise try again on the fresh copy.
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: row, error } = await db.from("league_state").select("data,updated_at").eq("id", 1).maybeSingle()
    if (error || !row) return json({ error: "Could not read the league data." }, 500)
    const state = row.data as State
    const problem = apply(state, body)
    if (problem) return json({ error: problem.error }, problem.status)

    const { data: written, error: werr } = await db
      .from("league_state")
      .update({ data: state, updated_at: new Date().toISOString() })
      .eq("id", 1)
      .eq("updated_at", row.updated_at)
      .select("updated_at")
    if (werr) return json({ error: "Could not save that." }, 500)
    if (written && written.length > 0) return json({ ok: true })
  }
  return json({ error: "The game was busy. Try that again." }, 503)
})
