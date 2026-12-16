// Lets anyone watching run a live game, with no sign-in and no code. It can do seven things and nothing else:
//   start  a live game from players that already exist (only when no game is live)
//   add    a basket for one of the live game's players
//   undo   the newest basket or empty trip added this way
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

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } })

const MAX_SCORES = 400
const MAX_REVIEWS = 60

type Score = { pid: string; points: number; bid?: string; at?: number } // at: when it was scored, ms since 1970
type Empty = { team: "A" | "B"; kind: "miss" | "turnover"; at: number; eid?: string }
type Game = {
  id: string
  date: string
  liveInProgress?: boolean
  liveTarget?: number
  prediction?: { pA: number; at: string }
  liveScores?: Score[]
  scorekeeperScores?: Score[]
  scorekeeperEmpty?: Empty[]
  liveEmpty?: Empty[]
  winner?: "A" | "B" | null
  teamA: string[]
  teamB: string[]
  [key: string]: unknown
}
type State = { players: { id: string }[]; games: Game[]; [key: string]: unknown }
type Body = { test?: boolean; action?: string; gameId?: string; pid?: string; points?: number; bid?: string; at?: number; note?: string; by?: string; videoTime?: number; url?: string; pA?: number; teamA?: string[]; teamB?: string[]; target?: number; date?: string; team?: string; kind?: string; eid?: string }

const total = (g: Game, team: string[]) => [...(g.liveScores ?? []), ...(g.scorekeeperScores ?? [])].filter((s) => team.includes(s.pid)).reduce((sum, s) => sum + s.points, 0)
const ids = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])
// When a basket was scored: the phone's own time, sent with it (a phone that lost signal sends it late), if that is within the last six
// hours; else now. Lets a recording's start time place each basket in the video.
const scoredAt = (v: unknown) => {
  const now = Date.now(), t = Number(v)
  return Number.isFinite(t) && t <= now + 60_000 && t >= now - 6 * 3600_000 ? Math.round(t) : now
}

// Applies one change to a copy of the state, or returns an error to send back.
function apply(state: State, body: Body): { error: string; status: number } | null {
  if (body.action === "start") {
    if (state.games.some((g) => g.liveInProgress)) return { error: "A game is already live.", status: 409 }
    const teamA = ids(body.teamA)
    const teamB = ids(body.teamB)
    const known = new Set(state.players.map((p) => p.id))
    if (teamA.length === 0 || teamB.length === 0) return { error: "Put at least one player on each team.", status: 400 }
    if (![...teamA, ...teamB].every((id) => known.has(id))) return { error: "Unknown player.", status: 400 }
    if (new Set([...teamA, ...teamB]).size !== teamA.length + teamB.length) return { error: "A player can only be on one team.", status: 400 }
    const target = Math.round(Number(body.target))
    if (!(target >= 1 && target <= 99)) return { error: "Pick a target between 1 and 99.", status: 400 }
    const id = String(body.gameId ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
    if (!id || state.games.some((g) => g.id === id)) return { error: "Bad game id.", status: 400 }
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date ?? "")) ? String(body.date) : new Date().toISOString().slice(0, 10)
    state.games.push({
      id,
      date,
      videoUrl: "",
      notes: "",
      winner: null,
      teamA,
      teamB,
      stats: [],
      matchups: [],
      scoringEvents: [],
      turnoverEvents: [],
      stealEvents: [],
      foulEvents: [],
      plays: [],
      liveInProgress: true,
      liveScores: [],
      liveTarget: target,
      startedAt: new Date().toISOString(),
      // A test game: no alerts, no Pick'em, and it is thrown away when it ends.
      ...(body.test === true ? { test: true } : {}),
      // The model's call, sent by the phone that started the game before anything was played.
      ...(Number(body.pA) > 0 && Number(body.pA) < 1 ? { prediction: { pA: Math.round(Number(body.pA) * 1000) / 1000, at: new Date().toISOString() } } : {}),
    })
    return null
  }

  const game = state.games.find((g) => g.id === body.gameId)
  if (!game || !game.liveInProgress) return { error: "That game is not live any more.", status: 409 }
  const scores = [...(game.scorekeeperScores ?? [])]

  if (body.action === "add") {
    const pid = String(body.pid ?? "")
    const points = Number(body.points)
    if (![...game.teamA, ...game.teamB].includes(pid)) return { error: "That player is not in this game.", status: 400 }
    if (![1, 2, 3].includes(points)) return { error: "A basket is worth 1, 2 or 3.", status: 400 }
    if (scores.length >= MAX_SCORES) return { error: "That is a lot of baskets for one game.", status: 400 }
    // A phone that lost signal sends the same basket again; the id makes that harmless.
    const bid = String(body.bid ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
    if (bid && scores.some((x) => x.bid === bid)) return null
    scores.push({ pid, points, ...(bid ? { bid } : {}), at: scoredAt(body.at) })
    game.scorekeeperScores = scores
    return null
  }
  if (body.action === "empty") {
    const team = body.team === "A" || body.team === "B" ? body.team : null
    const kind = body.kind === "miss" || body.kind === "turnover" ? body.kind : null
    if (!team || !kind) return { error: "Say which team and whether it was a miss or a turnover.", status: 400 }
    const empty = [...(game.scorekeeperEmpty ?? [])]
    if (empty.length >= MAX_SCORES) return { error: "That is a lot of trips for one game.", status: 400 }
    const eid = String(body.eid ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
    if (eid && empty.some((x) => x.eid === eid)) return null
    empty.push({ team, kind, at: scoredAt(body.at), ...(eid ? { eid } : {}) })
    game.scorekeeperEmpty = empty
    return null
  }
  if (body.action === "review") {
    const reviews = Array.isArray(game.reviews) ? [...(game.reviews as unknown[])] : []
    if (reviews.length >= MAX_REVIEWS) return { error: "That is a lot of reviews for one game.", status: 400 }
    const at = scoredAt(body.at)
    const note = String(body.note ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 140)
    const by = String(body.by ?? "")
    const known = state.players.some((p) => p.id === by)
    // Where the stream was when flagged, from a phone watching it: exact, so the clock is not needed.
    const vt = Number(body.videoTime)
    const videoTime = Number.isFinite(vt) && vt > 0 && vt < 86400 ? Math.round(vt * 10) / 10 : null
    reviews.push({ id: `rv_${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`, at, ...(note ? { note } : {}), ...(known ? { by } : {}), ...(videoTime ? { videoTime } : {}) })
    game.reviews = reviews
    return null
  }
  if (body.action === "stream") {
    const url = String(body.url ?? "").trim()
    let ok = false
    try {
      const u = new URL(url)
      ok = u.protocol === "https:" && /(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname) && url.length <= 200
    } catch {
      ok = false
    }
    if (!ok) return { error: "That is not a YouTube link.", status: 400 }
    game.streamUrl = url
    return null
  }
  if (body.action === "undo") {
    const empty = [...(game.scorekeeperEmpty ?? [])]
    const lastScore = scores.at(-1)
    const lastEmpty = empty.at(-1)
    if (!lastScore && !lastEmpty) return { error: "There is nothing added this way to undo.", status: 409 }
    if (lastEmpty && (!lastScore || (lastScore.at ?? 0) <= lastEmpty.at)) {
      empty.pop()
      game.scorekeeperEmpty = empty
      return null
    }
    scores.pop()
    game.scorekeeperScores = scores
    return null
  }
  if (body.action === "finish") {
    // A test game never reaches the stats: ending it throws it away.
    if (game.test === true) {
      state.games = state.games.filter((g) => g.id !== game.id)
      return null
    }
    const a = total(game, game.teamA)
    const b = total(game, game.teamB)
    if (a === 0 && b === 0) return { error: "Nobody has scored yet. There is nothing to finish.", status: 409 }
    game.liveScores = [...(game.liveScores ?? []), ...scores]
    delete game.scorekeeperScores
    if (game.scorekeeperEmpty?.length) game.liveEmpty = [...(game.liveEmpty ?? []), ...game.scorekeeperEmpty]
    delete game.scorekeeperEmpty
    delete game.liveInProgress
    game.winner = a > b ? "A" : b > a ? "B" : null
    game.endedAt = new Date().toISOString()
    // A streamed game keeps the stream as its video (YouTube keeps a live stream once it ends), unless it already has one.
    if (game.streamUrl && !game.videoUrl && !game.masterVideoId) game.videoUrl = game.streamUrl
    return null
  }
  return { error: "Unknown action.", status: 400 }
}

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
  return json({ error: "The game was busy. Try that again.", }, 409)
})
