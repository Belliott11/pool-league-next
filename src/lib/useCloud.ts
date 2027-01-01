import { useCallback, useEffect, useRef, useState } from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import { connect, fetchPublic, fetchRemote, isEditor, loadCloudConfig, saveRemote, type Remote } from "./cloud"
import { adoptScorekeeperScores } from "./live"
import { keepCloudMarks } from "./keepCloudMarks"
import { adoptDraftRoom, mergeTeamSets } from "./draftMerge"
import { liveVoting } from "./playOfYear"
import { revealing } from "./awardVote"
import { loadViewerCopy, saveViewerCopy, withoutLiveGames } from "./viewerCopy"
import { watchAuth } from "./authWatch"
import type { PooleanState } from "./types"

export type CloudStatus = "loading" | "off" | "ready"
export type SyncState = "idle" | "saving" | "saved" | "error" | "conflict" | "refused" | "old"

const SAVE_DELAY_MS = 1500
// A save that fails (no signal at the court) is retried by itself, backing off to a minute, and right away
// when the phone comes back online. Edits are always kept on the device too, so nothing is lost meanwhile.
const RETRY_START_MS = 5_000
const RETRY_MAX_MS = 60_000

const ADMIN_KEY = "pooleanIntelAdmin" // { id, email } of the editor, so the editor view still opens offline
const VERSION_KEY = "pooleanIntelCloudVersion" // the cloud version this device last saw or saved
const UNSENT_KEY = "pooleanIntelUnsent" // "1" while this device has edits the cloud has not received

const lsGet = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const lsSet = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    /* private mode: the offline extras just do not persist */
  }
}
// True when this phone has been an editor's: it opens straight into the editor view, so it never shows the visitor's saved copy first.
export const knownEditor = () => lsGet(ADMIN_KEY) !== null
const POLL_MS = 60_000
// While a live game is on, visitors refresh every few seconds so the score and odds follow along.
const LIVE_POLL_MS = 10_000
const POTY_POLL_MS = 4_000 // during a live Play of the Year vote

// Everything the app needs from the cloud: whether it is configured, who is signed in, the shared
// copy of the data, and a debounced save for editors.
export function useCloud() {
  const [status, setStatus] = useState<CloudStatus>("loading")
  const [admin, setAdmin] = useState(false)
  const [email, setEmail] = useState<string | null>(null)
  // A visitor's phone starts from the copy it saved last time (viewerCopy.ts), so the site opens at once; the fresh copy replaces it.
  const saved = useRef(knownEditor() ? null : loadViewerCopy())
  const [remote, setRemote] = useState<Remote | null>(() => (saved.current ? { ...saved.current.remote, state: withoutLiveGames(saved.current.remote.state) } : null))
  const [loaded, setLoaded] = useState(false)
  // When the data on screen is the saved copy (not yet replaced by a fresh one), the time it was last updated, for the "as of" note.
  const [savedAsOf, setSavedAsOf] = useState<string | null>(() => saved.current?.remote.updatedAt ?? null)
  const [error, setError] = useState<string | null>(null)
  const [sync, setSync] = useState<SyncState>("idle")
  const [syncMessage, setSyncMessage] = useState("")
  const clientRef = useRef<SupabaseClient | null>(null)
  const version = useRef<string | null>(null)
  const pending = useRef<PooleanState | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const retryMs = useRef(RETRY_START_MS)
  // True when this device had edits the cloud never received, so the editor view starts from them.
  const [recoverLocal, setRecoverLocal] = useState(false)
  // While the editor has a live game, friends may be adding baskets; the editor's app watches for them.
  const [watchLive, setWatchLive] = useState(false)
  const watchRef = useRef(false)
  watchRef.current = watchLive
  // `base`: the copy this device's edits started from, when it is known, so the page can take the change in beside its own edits.
  const [external, setExternal] = useState<(Remote & { base?: PooleanState | null }) | null>(null)
  // The shared data as it was at `version` (draftMerge.ts works out who changed what from it).
  const base = useRef<Remote | null>(null)
  const baseState = () => (base.current && base.current.updatedAt === version.current ? base.current.state : null)
  const inflight = useRef(false)
  // The editor said the next save may remove a lot (Past versions, Overwrite, Save mine anyway); good for that one save.
  const replace = useRef(false)
  const mergeTries = useRef(0)

  // `early`: the data already fetched without the library on the first load, used instead of fetching again.
  // Edits this device has not sent yet were made on an older copy, so the version they started from is kept until they are sent or thrown
  // away (`take`): marking the newer copy as seen would let the old one be saved over it with no warning (2026-12-29: 117 clip reviews lost).
  const refresh = useCallback(async (early?: Remote | null, take = false) => {
    const c = clientRef.current
    if (!c) return null
    try {
      const r = early ?? (await fetchRemote(c))
      if (take || lsGet(UNSENT_KEY) !== "1") {
        version.current = r?.updatedAt ?? null
        lsSet(VERSION_KEY, version.current)
      }
      base.current = r
      setRemote(r)
      setError(null)
      if (r) {
        saveViewerCopy(r)
        setSavedAsOf(null)
      }
      return r
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the shared data.")
      return null
    } finally {
      setLoaded(true)
    }
  }, [])

  const evaluateSession = useCallback(async () => {
    const c = clientRef.current
    if (!c) return
    const { data } = await c.auth.getSession()
    const user = data.session?.user
    const known = (() => {
      try {
        return JSON.parse(lsGet(ADMIN_KEY) ?? "null") as { id: string; email: string | null } | null
      } catch {
        return null
      }
    })()
    if (!user) {
      // Offline with an expired login the library cannot refresh: stay in the editor view the device already had.
      if (known && typeof navigator !== "undefined" && !navigator.onLine) {
        setEmail(known.email)
        setAdmin(true)
        return
      }
      setEmail(null)
      setAdmin(false)
      lsSet(ADMIN_KEY, null)
      return
    }
    setEmail(user.email ?? null)
    const editor = await isEditor(c)
    if (editor === null) setAdmin(known?.id === user.id)
    else {
      setAdmin(editor)
      lsSet(ADMIN_KEY, editor ? JSON.stringify({ id: user.id, email: user.email ?? null }) : null)
    }
  }, [])

  // Bumped when the signal comes back after a start-up that failed for lack of it, to try again.
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let sub: { unsubscribe: () => void } | undefined
    let dead = false
    const retryOnline = () => !dead && setAttempt((n) => n + 1)
    ;(async () => {
      const cfg = await loadCloudConfig()
      if (!cfg) {
        if (!dead) setStatus("off")
        return
      }
      const early = fetchPublic(cfg) // starts now, while the library below downloads
      const c = await connect(cfg)
      clientRef.current = c
      const cachedVersion = lsGet(VERSION_KEY)
      const unsent = lsGet(UNSENT_KEY) === "1"
      await evaluateSession()
      const first = await refresh(await early)
      // Edits made while offline: keep them, and make the next save compare against the version they were
      // based on, so if the cloud changed meanwhile it shows as a conflict instead of overwriting.
      if (unsent) {
        setRecoverLocal(true)
        version.current = cachedVersion
      } else if (!first && cachedVersion) version.current = cachedVersion
      if (dead) return
      setStatus("ready")
      sub = watchAuth(c.auth, evaluateSession)
    })().catch(() => {
      // No signal while starting (the database library could not download): the saved copy stays on screen; start again once online.
      window.addEventListener("online", retryOnline, { once: true })
    })
    return () => {
      dead = true
      sub?.unsubscribe()
      window.removeEventListener("online", retryOnline)
    }
  }, [evaluateSession, refresh, attempt])

  // A season team draft running (captains pick from their phones): phones follow it as closely as a live vote, so a captain hears at once
  // that it is their turn.
  const drafting = !!remote?.state.seasonTeamSets?.some((s) => s.drafting)
  const adminPoll = useCallback(async () => {
    const c = clientRef.current
    if (!c || pending.current || inflight.current) return
    try {
      const r = await fetchRemote(c)
      if (!r || pending.current || inflight.current || r.updatedAt === version.current) return
      const was = baseState()
      version.current = r.updatedAt
      base.current = r
      lsSet(VERSION_KEY, r.updatedAt)
      setExternal({ ...r, base: was })
    } catch {
      /* no signal: try again next time */
    }
  }, [])

  useEffect(() => {
    if (status !== "ready" || !admin) return
    // Quick while a game is live (friends add baskets); slow otherwise, to notice games others started or finished.
    const id = setInterval(() => void adminPoll(), watchLive || drafting ? 6_000 : 20_000)
    return () => clearInterval(id)
  }, [status, admin, watchLive, drafting, adminPoll])

  // A pick from the draft room asks for the fresh copy at once (draftRoom.ts).
  useEffect(() => {
    if (status !== "ready") return
    const now = () => void (admin ? adminPoll() : refresh())
    window.addEventListener("poolean:refresh", now)
    return () => window.removeEventListener("poolean:refresh", now)
  }, [status, admin, adminPoll, refresh])

  // A live Play of the Year vote, or a draft lottery being revealed: phones follow each step within a few seconds.
  const potyLive = drafting || liveVoting(remote?.state.playOfYear?.at(-1)) || !!remote?.state.seasonTeamSets?.some((s) => s.lottery && s.lottery.revealed < s.lottery.order.length) || revealing(remote?.state.awardBallots?.at(-1))
  const liveNow = !!remote?.state.games.some((g) => g.liveInProgress)
  // Viewers pick up the editor's changes: every minute, and whenever the tab comes back into view.
  useEffect(() => {
    if (status !== "ready" || admin) return
    const tick = () => void refresh()
    const id = setInterval(tick, potyLive ? POTY_POLL_MS : liveNow ? LIVE_POLL_MS : POLL_MS)
    const onVis = () => document.visibilityState === "visible" && tick()
    document.addEventListener("visibilitychange", onVis)
    window.addEventListener("online", tick) // signal back: fresh stats now, not at the next poll
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", onVis)
      window.removeEventListener("online", tick)
    }
  }, [status, admin, refresh, liveNow, potyLive])

  const flush = useCallback(async () => {
    const c = clientRef.current
    const next = pending.current
    if (!c || !next) return
    pending.current = null
    inflight.current = true
    const r = await saveRemote(c, next, version.current, replace.current).finally(() => {
      inflight.current = false
    })
    // A dropped connection tries the same save again; any answer from the database uses the permission up.
    if (r.ok || r.conflict || r.refused) replace.current = false
    if (r.ok) {
      mergeTries.current = 0
      version.current = r.updatedAt
      base.current = { state: next, updatedAt: r.updatedAt }
      lsSet(VERSION_KEY, r.updatedAt)
      retryMs.current = RETRY_START_MS
      if (!pending.current) lsSet(UNSENT_KEY, "0")
      setSync(pending.current ? "saving" : "saved")
      setSyncMessage("")
    } else {
      // During a live game a conflict is usually a friend's basket: take their baskets and save again. Otherwise it may be a captain's
      // pick, offer or answer: keep both when only the season teams changed and the two do not clash (draftMerge.ts).
      if (r.conflict && mergeTries.current < 3) {
        mergeTries.current++
        try {
          const latest = await fetchRemote(c)
          const mine = pending.current ?? next, from = baseState()
          const sets = latest && from ? mergeTeamSets(from.seasonTeamSets, mine.seasonTeamSets, latest.state.seasonTeamSets) : null
          const both = !latest ? null : watchRef.current ? keepCloudMarks(adoptScorekeeperScores(sets ? { ...mine, seasonTeamSets: sets } : mine, latest.state), latest.state) : adoptDraftRoom(mine, from, latest.state)
          if (latest && both) {
            pending.current = both
            version.current = latest.updatedAt
            base.current = latest
            setExternal({ ...latest, base: from })
            setSync("saving")
            void flush()
            return
          }
        } catch {
          /* fall through to the normal conflict handling */
        }
      }
      pending.current ??= next
      setSync(r.conflict ? "conflict" : r.refused === "much" ? "refused" : r.refused === "old" ? "old" : "error")
      setSyncMessage(r.message)
      if (!r.conflict && !r.refused) {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => void flush(), retryMs.current)
        retryMs.current = Math.min(retryMs.current * 2, RETRY_MAX_MS)
      }
    }
  }, [])

  // Back online: send whatever is waiting straight away.
  useEffect(() => {
    const go = () => {
      if (!pending.current) return
      clearTimeout(timer.current)
      retryMs.current = RETRY_START_MS
      void flush()
    }
    window.addEventListener("online", go)
    return () => window.removeEventListener("online", go)
  }, [flush])

  // Editors call this after every change; the save waits for a pause so a burst is one write.
  const push = useCallback(
    (state: PooleanState) => {
      pending.current = state
      lsSet(UNSENT_KEY, "1")
      setSync("saving")
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS)
    },
    [flush],
  )

  // Replace whatever is in the cloud with this copy (first publish, or "mine wins" after a conflict).
  const overwrite = useCallback(
    async (state: PooleanState) => {
      clearTimeout(timer.current)
      setSync("saving")
      const latest = await refresh(undefined, true)
      const merged = keepCloudMarks(state, latest?.state)
      pending.current = merged
      replace.current = true
      await flush()
      await refresh()
      return merged
    },
    [flush, refresh],
  )

  // The editor chose to go back to a past version: the save that follows may remove a lot.
  const allowReplace = useCallback(() => {
    replace.current = true
  }, [])

  // After the save guard said no: the editor means it. The copy as it was is kept in Past versions.
  const saveAnyway = useCallback(async () => {
    replace.current = true
    setSync("saving")
    await flush()
  }, [flush])

  // After a conflict: drop the unsaved local change and take what the cloud has.
  const acceptRemote = useCallback(async () => {
    clearTimeout(timer.current)
    replace.current = false
    pending.current = null
    lsSet(UNSENT_KEY, "0")
    const r = await refresh()
    setSync("idle")
    setSyncMessage("")
    return r
  }, [refresh])

  const signIn = useCallback(
    async (emailAddress: string, password: string): Promise<string | null> => {
      const c = clientRef.current
      if (!c) return "The cloud is not set up."
      const { error: err } = await c.auth.signInWithPassword({ email: emailAddress, password })
      if (err) return err.message
      await evaluateSession()
      const { data } = await c.auth.getSession()
      if (data.session && (await isEditor(c)) === false) {
        await c.auth.signOut()
        await evaluateSession()
        return "That account is not set up as an editor."
      }
      return null
    },
    [evaluateSession],
  )

  const signOut = useCallback(async () => {
    clearTimeout(timer.current)
    pending.current = null
    setSync("idle")
    await clientRef.current?.auth.signOut()
    await evaluateSession()
    await refresh()
  }, [evaluateSession, refresh])

  // An editor's page keeps its own copy, so a refresh there takes the newer copy in (adminPoll) instead of only marking it as seen.
  const refreshNow = useCallback(async () => {
    if (admin && base.current) await adminPoll()
    else await refresh()
  }, [admin, adminPoll, refresh]) // never handed an event or other argument by mistake
  // A visitor with a saved copy can be shown the site before the cloud has finished starting.
  const early = status === "loading" && !!saved.current && !!remote
  return { status, admin, email, remote, loaded, error, savedAsOf, early, sync, syncMessage, recoverLocal, external, setWatchLive, refresh: refreshNow, push, overwrite, allowReplace, saveAnyway, acceptRemote, signIn, signOut }
}

export type Cloud = ReturnType<typeof useCloud>
