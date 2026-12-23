// What each live-score action does to the league data (index.ts says who may do what). No imports, so the site's tests run it as it is
// (src/lib/scoreQueue.test.ts).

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
export type State = { players: { id: string }[]; games: Game[]; [key: string]: unknown }
export type Body = { target_id?: string; test?: boolean; action?: string; gameId?: string; pid?: string; points?: number; bid?: string; at?: number; note?: string; by?: string; videoTime?: number; url?: string; pA?: number; teamA?: string[]; teamB?: string[]; target?: number; date?: string; team?: string; kind?: string; eid?: string }

const total = (g: Game, team: string[]) => [...(g.liveScores ?? []), ...(g.scorekeeperScores ?? [])].filter((s) => team.includes(s.pid)).reduce((sum, s) => sum + s.points, 0)
const clean = (v: unknown) => String(v ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
const ids = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])
// When a basket was scored: the phone's own time, sent with it (a phone that lost signal sends it late), if that is within the last six
// hours; else now. Lets a recording's start time place each basket in the video.
const scoredAt = (v: unknown) => {
  const now = Date.now(), t = Number(v)
  return Number.isFinite(t) && t <= now + 60_000 && t >= now - 6 * 3600_000 ? Math.round(t) : now
}

// Applies one change to a copy of the state, or returns an error to send back.
export function apply(state: State, body: Body): { error: string; status: number } | null {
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
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date ?? "")) ? String(body.date) : new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })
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
    const bid = clean(body.bid)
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
    const eid = clean(body.eid)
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
    // Which basket or empty trip to take back, by its own id. One that is already gone is fine: the phone never heard the first answer.
    const undoId = clean(body.target_id)
    if (undoId) {
      game.scorekeeperScores = scores.filter((x) => x.bid !== undoId)
      if (game.scorekeeperEmpty) game.scorekeeperEmpty = game.scorekeeperEmpty.filter((x) => x.eid !== undoId)
      return null
    }
    // An older page, or Poolean, names none: the newest one.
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
