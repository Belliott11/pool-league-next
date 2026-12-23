// What a friend taps while keeping score, on its way to the shared game. Everything goes out one at a time in the order it was tapped, and
// stays on the phone until it has: through no signal, leaving the page or closing the site. The live-score function counts each id once, so
// sending one again after a lost answer is harmless.
import { useSyncExternalStore } from "react"
import { sendBasket, sendEmptyTrip, undoBasket, type Reply } from "./scorekeeper"
import type { Game } from "./types"

type Base = { gameId: string; id: string; at: number; tried?: boolean; sentAt?: number }
export type Basket = Base & { kind: "basket"; pid: string; points: number }
export type Empty = Base & { kind: "empty"; team: "A" | "B"; trip: "miss" | "turnover" }
export type Undo = Base & { kind: "undo" } // id: the basket or empty trip to take back
export type Op = Basket | Empty | Undo
export type Line = { ops: Op[]; refused: Basket[]; offline: boolean }

const KEY = "pooleanScoreQueue"
const RETRY_MS = 2_500
const KEEP_MS = 6 * 3600_000 // the function dates an older tap as now, and its game is long over
const SETTLE_MS = 5_000

/** The game as this phone should show it: the shared copy, plus what is still on its way, less what was undone. */
export function overlay(game: Game, ops: Op[]): Game {
  const mine = ops.filter((o) => o.gameId === game.id)
  if (!mine.length) return game
  const undone = new Set(mine.filter((o) => o.kind === "undo").map((o) => o.id))
  const scores = game.scorekeeperScores ?? [], empty = game.scorekeeperEmpty ?? []
  const seen = new Set<string | undefined>([...scores.map((s) => s.bid), ...empty.map((e) => e.eid)])
  const fresh = mine.filter((o) => !seen.has(o.id) && !undone.has(o.id))
  return {
    ...game,
    scorekeeperScores: [...scores.filter((s) => !s.bid || !undone.has(s.bid)), ...fresh.flatMap((o) => (o.kind === "basket" ? [{ pid: o.pid, points: o.points, bid: o.id, at: o.at }] : []))],
    scorekeeperEmpty: [...empty.filter((e) => !e.eid || !undone.has(e.eid)), ...fresh.flatMap((o) => (o.kind === "empty" ? [{ team: o.team, kind: o.trip, eid: o.id, at: o.at }] : []))],
  }
}

/** The newest thing a friend added, which is what "Undo last added" takes back. */
export function newest(game: Game): { id?: string } | null {
  const s = game.scorekeeperScores?.at(-1), e = game.scorekeeperEmpty?.at(-1)
  if (!s && !e) return null
  return e && (!s || (s.at ?? 0) <= e.at) ? { id: e.eid } : { id: s!.bid }
}

type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }
type Senders = { basket: typeof sendBasket; empty: typeof sendEmptyTrip; undo: typeof undoBasket }

export function createQueue(store: Store, send: Senders, onSent: () => void = () => {}) {
  let line: Line = { ops: [], refused: [], offline: false }
  let sending = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? "null") as Partial<Line> | null
    const recent = <T extends Base>(l?: T[]) => (l ?? []).filter((o) => Date.now() - o.at < KEEP_MS)
    if (saved) line = { ops: recent(saved.ops), refused: recent(saved.refused), offline: false }
  } catch {
    /* nothing saved, or it cannot be read */
  }
  const set = (next: Partial<Line>) => {
    line = { ...line, ...next }
    try {
      store.setItem(KEY, JSON.stringify({ ops: line.ops, refused: line.refused }))
    } catch {
      /* private mode: kept only while the page is open */
    }
    listeners.forEach((l) => l())
  }
  const patch = (op: Op, change: Partial<Base>) => {
    const next = { ...op, ...change } as Op
    set({ ops: line.ops.map((o) => (o === op ? next : o)) })
    return next
  }

  async function pump(): Promise<void> {
    if (sending) return
    const waiting = line.ops.find((o) => !o.sentAt)
    if (!waiting) return
    sending = true
    clearTimeout(timer)
    // Marked before it goes: from here it may be on the server even if no answer comes back.
    const op = patch(waiting, { tried: true })
    const r: Reply = await (op.kind === "basket"
      ? send.basket(op.gameId, op.pid, op.points, op.id, op.at)
      : op.kind === "empty"
        ? send.empty(op.gameId, op.team, op.trip, op.id, op.at)
        : send.undo(op.gameId, op.id)
    ).catch((): Reply => ({ ok: false, error: "", retry: true }))
    sending = false
    if (!r.ok && r.retry) {
      set({ offline: true })
      timer = setTimeout(() => void pump(), RETRY_MS)
      return
    }
    if (r.ok) {
      // An undo that landed also ends the wait for its basket: the shared copy may never show it.
      const ops = op.kind === "undo" ? line.ops.filter((o) => o === op || o.id !== op.id) : line.ops
      set({ offline: false, ops: ops.map((o) => (o === op ? ({ ...op, sentAt: Date.now() } as Op) : o)) })
      onSent()
    } else {
      // Refused for good (the game ended first, for example). A basket that was going to be undone anyway is no loss.
      const undone = line.ops.some((o) => o.kind === "undo" && o.id === op.id)
      set({ offline: false, ops: line.ops.filter((o) => o.id !== op.id), refused: op.kind === "basket" && !undone ? [...line.refused, op] : line.refused })
      onSent() // the shared copy has moved on without this phone
    }
    return pump()
  }

  const push = (op: Op) => {
    set({ ops: [...line.ops, op] })
    void pump()
  }
  return {
    get: () => line,
    subscribe: (l: () => void) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    pump,
    basket: (gameId: string, id: string, pid: string, points: number, at = Date.now()) => push({ kind: "basket", gameId, id, pid, points, at }),
    empty: (gameId: string, id: string, team: "A" | "B", trip: "miss" | "turnover", at = Date.now()) => push({ kind: "empty", gameId, id, team, trip, at }),
    undo(gameId: string, id: string) {
      const here = line.ops.find((o) => o.id === id && o.kind !== "undo")
      if (here && !here.tried) return set({ ops: line.ops.filter((o) => o !== here) }) // never left the phone
      if (!line.ops.some((o) => o.kind === "undo" && o.id === id)) push({ kind: "undo", gameId, id, at: Date.now() })
    },
    /** A fresh shared copy is here: forget what it already has, and what was sent a while ago and is not in it (someone else undid it). */
    settle(game: Game, now = Date.now()) {
      const seen = new Set<string | undefined>([...(game.scorekeeperScores ?? []).map((s) => s.bid), ...(game.scorekeeperEmpty ?? []).map((e) => e.eid)])
      const ops = line.ops.filter((o) => o.gameId !== game.id || !o.sentAt || ((o.kind === "undo") === seen.has(o.id) && now - o.sentAt < SETTLE_MS))
      if (ops.length !== line.ops.length) set({ ops })
    },
    clearRefused: () => set({ refused: [] }),
  }
}

const memory: Store = { getItem: () => null, setItem: () => {} }
const phone = (): Store => {
  try {
    return globalThis.localStorage ?? memory
  } catch {
    return memory
  }
}
export const scoreQueue = createQueue(phone(), { basket: sendBasket, empty: sendEmptyTrip, undo: undoBasket }, () => window.dispatchEvent(new Event("poolean-refresh")))
export const useScoreQueue = () => useSyncExternalStore(scoreQueue.subscribe, scoreQueue.get)
