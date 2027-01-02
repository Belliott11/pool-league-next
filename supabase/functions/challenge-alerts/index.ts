// Challenge alerts: a notification to one player when somebody challenges them, accepts theirs, or passes them.
//   POST {news}     sends each row of challenge_news (supabase/challengeNews.sql) not sent yet to the phones of the player it is for. Called by
//                   the trigger on challenges. Only ever sends what the database already holds, once, so a stray call does no harm.
//   POST {leaders, token}  who is in front of each challenge, from .github/workflows/challenge-leaders.yml, which works it out with the site's own
//                   code. `token` is GitHub's signed word that the call comes from that workflow on main; nothing else is believed. A change
//                   of leader tells the one who was passed, at most once a day a challenge.
// webpush.ts is a copy of the game-alerts function's and challengeWords.ts of the site's own. In Supabase: Verify JWT is off.
import { createClient } from "npm:@supabase/supabase-js@2"
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5"
import { challengeNews } from "./challengeWords.ts"
import { send, type Subscription, type Vapid } from "./webpush.ts"

const SITE = "https://intel.poolean.net/"
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } })

// Challenge news not sent yet, each to the phones of the player it is for. A row is claimed before it is sent, so it goes out once.
async function sendNews(): Promise<number> {
  const { data: rows } = await db.from("challenge_news").update({ pushed_at: new Date().toISOString() }).is("pushed_at", null).gt("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString()).select("id, event, to_player, by_player, kind, season")
  if (!rows?.length) return 0
  const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth, player").in("player", [...new Set(rows.map((r) => r.to_player))])
  if (!subs?.length) return 0
  const { data: league } = await db.from("league_state").select("data->players").eq("id", 1).single()
  const players = (league?.players ?? []) as { id: string; name: string }[]
  // The signing key the game-alerts function made; phones subscribed with it.
  const { data: key } = await db.from("push_vapid").select("d, x, y").eq("id", 1).single()
  if (!key) return 0
  const v: Vapid = { ...key, subject: SITE }
  let sent = 0
  for (const r of rows) {
    const by = players.find((p) => p.id === r.by_player)?.name
    const words = by ? challengeNews(r.event, r.kind, r.season, by) : null
    if (!words) continue
    const payload = JSON.stringify({ ...words, url: `${SITE}#/player/${encodeURIComponent(r.to_player)}`, tag: `challenge-${r.id}` })
    for (const s of subs.filter((x) => x.player === r.to_player)) {
      try {
        const status = await send(s as Subscription, payload, v, 24 * 3600)
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint)
        else if (status < 300) sent++
      } catch {
        // One phone's push service being down does not stop the rest.
      }
    }
  }
  return sent
}

const REPO = "Belliott11/pool-league-next"
const keys = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"))
// Only the leaders workflow, on main, in this repository.
async function fromWorkflow(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: "https://token.actions.githubusercontent.com", audience: "poolean-challenge-leaders" })
    return String(payload.job_workflow_ref).toLowerCase() === `${REPO}/.github/workflows/challenge-leaders.yml@refs/heads/main`.toLowerCase()
  } catch {
    return false
  }
}

// Takes who leads each challenge now and writes news for whoever was passed.
async function takeLeaders(leaders: Record<string, unknown>): Promise<number> {
  const { data: all } = await db.from("challenges").select("id, from_player, to_player, kind, season").eq("status", "accepted")
  const { data: was } = await db.from("challenge_leaders").select("challenge, leader")
  const { data: lately } = await db.from("challenge_news").select("challenge").eq("event", "passed").gt("created_at", new Date(Date.now() - 20 * 3600 * 1000).toISOString())
  let passed = 0
  for (const c of all ?? []) {
    const now = leaders[c.id]
    if (now !== c.from_player && now !== c.to_player) continue // even, or not enough to count yet
    const before = was?.find((w) => w.challenge === c.id)?.leader
    if (before === now) continue
    // Passed twice in a day is told once: the old leader stays on record, so a lead that lasts is told the day after.
    if (before && lately?.some((n) => n.challenge === c.id)) continue
    if (before) {
      const { error } = await db.from("challenge_news").insert({ challenge: c.id, event: "passed", to_player: before, by_player: now, kind: c.kind, season: c.season })
      if (error) continue
      passed++
    }
    await db.from("challenge_leaders").upsert({ challenge: c.id, leader: now, at: new Date().toISOString() })
  }
  return passed
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405)
  try {
    const body = (await req.json().catch(() => ({}))) as { news?: boolean; leaders?: Record<string, unknown>; token?: string }
    if (body.leaders && typeof body.leaders === "object") {
      if (!(await fromWorkflow(String(body.token ?? "")))) return json({ error: "not the leaders workflow" }, 403)
      return json({ passed: await takeLeaders(body.leaders), sent: await sendNews() })
    }
    return json({ sent: body.news ? await sendNews() : 0 })
  } catch (e) {
    console.error(e)
    return json({ error: "failed" }, 500)
  }
})
