import { afterEach, describe, expect, it, vi } from "vitest"
import { apply, type Body, type State } from "../../supabase/functions/live-score/apply"
import { adoptScorekeeperScores } from "./live"
import { createQueue, newest, overlay } from "./scoreQueue"
import { liveScoreOf } from "./stats"
import type { Reply } from "./scorekeeper"
import type { Game, PooleanState } from "./types"

// Friends' phones keeping score on a pool's signal, through the live-score function's own rules on a made-up game.
type Net = "ok" | "none" | "lost"
function server() {
  const state = { players: [{ id: "ben" }, { id: "zach" }], games: [{ id: "g", date: "2027-06-01", teamA: ["ben"], teamB: ["zach"], liveInProgress: true, liveScores: [] }] } as unknown as State
  const post = (body: Body): Reply => {
    const p = apply(state, body)
    return p ? { ok: false, error: p.error } : { ok: true }
  }
  const game = () => structuredClone(state.games[0]) as unknown as Game
  return { state, post, game, score: () => `${liveScoreOf(game(), ["ben"])}-${liveScoreOf(game(), ["zach"])}` }
}
function phone(s: ReturnType<typeof server>, saved = new Map<string, string>()) {
  const p = { net: "ok" as Net, slow: 0, saved }
  const via = async (body: Body): Promise<Reply> => {
    const net = p.net
    await new Promise((r) => setTimeout(r, p.slow))
    if (net === "none") return { ok: false, error: "no signal", retry: true }
    const r = s.post(body)
    return net === "lost" ? { ok: false, error: "no signal", retry: true } : r
  }
  const q = createQueue(
    { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v) },
    {
      basket: (gameId, pid, points, bid, at) => via({ action: "add", gameId, pid, points, bid, at }),
      empty: (gameId, team, kind, eid, at) => via({ action: "empty", gameId, team, kind, eid, at }),
      undo: (gameId, id) => via({ action: "undo", gameId, target_id: id }),
    },
  )
  return Object.assign(p, { q, shown: () => { const g = overlay(s.game(), q.get().ops); return `${liveScoreOf(g, ["ben"])}-${liveScoreOf(g, ["zach"])}` } })
}
const pass = (ms = 200) => vi.advanceTimersByTimeAsync(ms)

describe("keeping score on a bad signal", () => {
  vi.useFakeTimers()
  afterEach(() => void vi.clearAllTimers())

  it("counts every basket from two phones once", async () => {
    const s = server(), a = phone(s), b = phone(s)
    for (let i = 0; i < 5; i++) { a.q.basket("g", `a${i}`, "ben", 2); b.q.basket("g", `b${i}`, "zach", 3) }
    await pass()
    expect(s.score()).toBe("10-15")
  })

  it("keeps baskets with no signal through closing the page, and sends them once", async () => {
    const s = server(), one = phone(s)
    one.net = "none"; one.q.basket("g", "x1", "ben", 2); one.q.basket("g", "x2", "ben", 3); await pass()
    expect([s.score(), one.shown(), one.q.get().offline]).toEqual(["0-0", "5-0", true])
    const again = phone(s, one.saved); void again.q.pump(); await pass()
    expect(s.score()).toBe("5-0")
  })

  it("counts a basket and an undo once when the answer is lost", async () => {
    const s = server(), one = phone(s)
    one.net = "lost"; one.q.basket("g", "x1", "ben", 2); await pass(); one.net = "ok"; await pass(3000)
    one.q.basket("g", "x2", "ben", 3); await pass()
    expect(s.score()).toBe("5-0")
    one.net = "lost"; one.q.undo("g", "x2"); await pass(6000); one.net = "ok"; await pass(3000)
    expect(s.score()).toBe("2-0")
  })

  it("undoes a basket that is still going out, and leaves the next one", async () => {
    const s = server(), one = phone(s)
    one.slow = 50; one.q.basket("g", "x1", "ben", 2); one.q.basket("g", "x2", "zach", 3); one.q.undo("g", "x1")
    expect(one.shown()).toBe("0-3"); await pass(400)
    expect([s.score(), one.shown()]).toEqual(["0-3", "0-3"])
  })

  it("does not wait forever for a basket someone else took back", async () => {
    const s = server(), one = phone(s)
    one.q.basket("g", "x1", "ben", 2); await pass()
    s.post({ action: "undo", gameId: "g" }); await pass(6000); one.q.settle(s.game())
    expect([one.shown(), one.q.get().ops.length]).toEqual(["0-0", 0])
  })

  it("keeps a basket the game ended without, to tell the editor", async () => {
    const s = server(), one = phone(s)
    s.post({ action: "add", gameId: "g", pid: "ben", points: 2, bid: "y" })
    one.net = "none"; one.q.basket("g", "x1", "zach", 3); await pass(); s.post({ action: "finish", gameId: "g" }); one.net = "ok"; await pass(3000)
    expect(one.q.get().refused.map((o) => [o.pid, o.points])).toEqual([["zach", 3]])
    expect(one.q.get().ops).toHaveLength(0)
  })

  it("undo takes the newest basket or empty trip; Poolean's undo with no id still works", async () => {
    const s = server(), one = phone(s)
    one.q.basket("g", "x1", "ben", 2); await pass(); one.q.empty("g", "e1", "B", "miss"); await pass()
    expect(newest(s.game())).toEqual({ id: "e1" })
    s.post({ action: "undo", gameId: "g" }); expect(newest(s.game())).toEqual({ id: "x1" })
  })
})

describe("the editor's unsaved copy when a friend finishes the game", () => {
  it("stays finished, with the friend's baskets and the editor's late one", () => {
    const s = server(), local = { players: [], games: [{ ...s.game(), liveScores: [{ pid: "zach", points: 3, at: 5 }] }] } as unknown as PooleanState
    s.post({ action: "add", gameId: "g", pid: "ben", points: 2, bid: "y" }); s.post({ action: "finish", gameId: "g" })
    const g = adoptScorekeeperScores(local, { players: [], games: [s.game()] } as unknown as PooleanState).games[0]
    expect(g.liveInProgress).toBeUndefined()
    expect([liveScoreOf(g, ["ben"]), liveScoreOf(g, ["zach"]), g.winner]).toEqual([2, 3, "B"])
  })
})
