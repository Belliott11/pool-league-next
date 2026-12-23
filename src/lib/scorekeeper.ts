import { getClient } from "./cloud"

// Anyone watching can run a live game through the `live-score` function: start one (from existing players,
// when none is live), add baskets, undo the last one added this way, and finish it. Nothing else.

// retry: the basket never got an answer (no signal, or the server hiccuped), so sending it again is safe.
export type Reply = { ok: true } | { ok: false; error: string; retry?: boolean }

async function call(body: Record<string, unknown>): Promise<Reply> {
  const client = getClient()
  if (!client) return { ok: false, error: "Scorekeeping needs the shared-data cloud.", retry: true }
  const { error } = await client.functions.invoke("live-score", { body })
  if (!error) return { ok: true }
  const res = (error as { context?: Response }).context
  // Checked before the message: a busy server also sends one, and that basket has to be sent again.
  if (res && res.status >= 500) return { ok: false, error: "The scoreboard is busy. Trying again.", retry: true }
  if (res && typeof res.json === "function") {
    try {
      const j = (await res.json()) as { error?: string }
      if (j.error) return { ok: false, error: j.error }
    } catch {
      /* not json */
    }
    if (res.status === 404) return { ok: false, error: "Scorekeeping is not set up yet. The league editor needs to add it." }
  }
  return { ok: false, error: "Waiting for signal. Baskets are saved here and will send when you are back online.", retry: true }
}

export const sendBasket = (gameId: string, pid: string, points: number, bid: string, at?: number): Promise<Reply> => call({ action: "add", gameId, pid, points, bid, ...(at ? { at } : {}) })
export const startGame = (gameId: string, date: string, teamA: string[], teamB: string[], target: number, pA?: number): Promise<Reply> =>
  call({ action: "start", gameId, date, teamA, teamB, target, pA })
export const finishGame = (gameId: string): Promise<Reply> => call({ action: "finish", gameId })
// id: the basket or empty trip to take back. Without one (added by an older page or Poolean) the newest goes.
export const undoBasket = (gameId: string, id?: string): Promise<Reply> => call({ action: "undo", gameId, ...(id ? { target_id: id } : {}) })
// Flags a moment of the live game for a second look ("Review that"): when it was tapped, an optional note, and who flagged it.
export const flagReview = (gameId: string, at: number, note?: string, by?: string | null, videoTime?: number | null): Promise<Reply> =>
  call({ action: "review", gameId, at, ...(note ? { note } : {}), ...(by ? { by } : {}), ...(typeof videoTime === "number" && videoTime > 0 ? { videoTime } : {}) })
// Saves the game's YouTube live link, so everyone watching sees the stream with replay buttons.
export const setStream = (gameId: string, url: string): Promise<Reply> => call({ action: "stream", gameId, url })
// A trip that ended without a basket, so the live odds know who has the ball (liveTrips.ts). eid stops a retry counting twice.
export const sendEmptyTrip = (gameId: string, team: "A" | "B", kind: "miss" | "turnover", eid: string, at = Date.now()): Promise<Reply> =>
  call({ action: "empty", gameId, team, kind, eid, at })
