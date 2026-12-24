import { describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import type { Game, PooleanState } from "@/lib/types"

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const g = (id: string, date: string, extra: Record<string, unknown> = {}): Game =>
  ({ id, date, teamA: ["a"], teamB: ["b"], winner: "A", stats: [], scoringEvents: [], ...extra }) as unknown as Game
const LIVE = "public/test-data.json"

describe("season futures", () => {
  it("prices a bet on the games finished before it was placed", async () => {
    const { stateAt } = await import("@/lib/futures")
    const state = {
      players: [],
      games: [
        g("1", "2030-06-01"),
        g("2", "2030-06-08", { endedAt: "2030-06-08T22:00:00Z" }), // 6 PM in New York, before the bet
        g("3", "2030-06-08", { endedAt: "2030-06-09T01:00:00Z" }), // 9 PM, after it
        g("4", "2030-06-08"), // no end time on the bet's own day: left out
        g("5", "2030-06-10"),
        g("6", "2030-06-01", { test: true }),
      ],
    } as unknown as PooleanState
    expect(stateAt(state, "2030-06-08T23:30:00Z").games.map((x) => x.id)).toEqual(["1", "2"])
    // A bet late at night is on the New York date, not the UTC one.
    expect(stateAt(state, "2030-06-09T03:30:00Z").games.map((x) => x.id)).toEqual(["1", "2", "3"])
  })

  it("has no odds, not an empty list, after a first night that is scored but not filmed", async () => {
    const { futureOdds } = await import("@/lib/futures")
    const live = g("1", "2031-06-01", { teamA: ["a", "c"], teamB: ["b", "d"], liveScores: [{ pid: "a", points: 3 }, { pid: "b", points: 2 }], turnoverEvents: [], stealEvents: [], foulEvents: [] })
    const state = { players: ["a", "b", "c", "d"].map((id) => ({ id, name: id })), games: [live], currentSeasonStartedAt: "2031-06-01" } as unknown as PooleanState
    expect(futureOdds(state, "season:2031-06-01", "mvp", "2031-06-02T15:00:00Z")).toBeNull()
  })

  it("pays 100 x (what happened less the chance it had), so a fair bettor breaks even", async () => {
    const { futurePoints } = await import("@/lib/futures")
    expect(futurePoints(0.2, 1)).toBe(80)
    expect(futurePoints(0.2, 0)).toBe(-20)
    expect(futurePoints(0.8, 0.5)).toBe(-30) // a shared first place pays its share
  })

  it("names each market and the season or set it belongs to", async () => {
    const { futureKey, FUTURE_MARKETS } = await import("@/lib/futures")
    expect(FUTURE_MARKETS).toEqual(["mvp", "best-player", "dpoy", "title"])
    const state = { players: [], games: [], currentSeasonStartedAt: "2031-06-01", seasonTeamSets: [{ id: "s1", from: "2031-06-01", teams: [] }] } as unknown as PooleanState
    expect(futureKey(state, "mvp")).toBe("season:2031-06-01")
    expect(futureKey(state, "title")).toBe("set:s1")
    expect(futureKey({ ...state, seasonTeamSets: [] }, "title")).toBeNull()
  })

  it.skipIf(!fs.existsSync(LIVE))("settles once the season closes: the leader at the end pays 100 x (1 less its price)", async () => {
    const state = JSON.parse(fs.readFileSync(LIVE, "utf8")) as PooleanState
    const { startNewSeason } = await import("@/lib/newSeason")
    const { settleFuture, futureChance, futureKey } = await import("@/lib/futures")
    const { awardOdds } = await import("@/lib/awardOdds")
    const dates = state.games.filter((x) => !x.test && !x.liveInProgress).map((x) => x.date).sort()
    const mid = dates.at(-1)!
    const at = `${mid}T12:00:00Z` // the morning of `mid` in New York: every game before that night counts
    const open = { ...state, seasonTeamSets: [] }
    const key = futureKey(open, "mvp")!
    const leader = awardOdds({ ...open, games: open.games.filter((x) => x.date < mid) })!.odds.mvp[0]
    const bet = { gameId: key, kind: "future" as const, key: "mvp", voter: "zz", pick: leader.id, at }
    expect(futureChance(open, bet)).toBeCloseTo(leader.chance, 6)
    expect(settleFuture(open, bet)).toBeNull() // the season has not closed
    const closed = startNewSeason(open, "2099-01-01", "Test season")
    const winner = awardOdds(open, { planned: 0 })!.odds.mvp
    const share = winner.find((w) => w.id === leader.id)?.chance ?? 0
    const s = settleFuture(closed, bet)!
    expect(s.points).toBe(Math.round(100 * (share - leader.chance)))
    expect(s.right).toBe(share > 0)
  })
})

describe("futures on the betting board", () => {
  it("adds a settled future to its bettor's points, counted on the day its season closed", async () => {
    const { bettingBoard } = await import("@/lib/bets")
    const state = { players: [], games: [] } as unknown as PooleanState
    const f = { bet: { gameId: "season:", kind: "future" as const, key: "mvp", voter: "a", pick: "b" }, label: "MVP race future", right: true, points: 80, closedOn: "2031-05-01" }
    expect(bettingBoard(state, [], [], {}, [f])[0]).toMatchObject({ voter: "a", points: 80, right: 1, bets: 1 })
    expect(bettingBoard(state, [], [], { through: "2031-04-30" }, [f])).toEqual([])
    expect(bettingBoard(state, [], [], { after: "2031-04-30" }, [f])).toHaveLength(1)
  })
})
