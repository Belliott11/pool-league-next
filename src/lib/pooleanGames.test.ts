import { describe, expect, it } from "vitest"
import { dropPooled, gameFromPooled, pooledDate, settlePooled, withPooled, type PooledRow } from "./pooleanGames"
import { boardSeasons, rankBoard } from "./rankBoard"
import { setFilters } from "./filters"
import type { Game, PooleanState } from "./types"

const AFTER = "2026-08-16"
const row = (id: string, over: Partial<PooledRow> = {}): PooledRow => ({ id, date: "Tue Jun 1", created: "2027-06-01 23:10:00.000Z", teamA: ["ben", "zach"], teamB: ["adam", "evan"], winner: "A", stats: null, statsLive: false, target: 0, order: 0, ...over })
const game = (id: string, over: Partial<Game> = {}): Game => ({ id, date: "2027-06-01", teamA: ["ben", "zach"], teamB: ["adam", "evan"], winner: "A", stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [], ...over })
const league = (games: Game[] = []): PooleanState => ({ players: ["ben", "zach", "adam", "evan"].map((id) => ({ id, name: id })), games }) as PooleanState

describe("games logged in Poolean", () => {
  it("reads the day from the label, with the year it was logged in", () => {
    expect(pooledDate("Sun Jul 5", "2026-07-09 20:03:23.061Z")).toBe("2026-07-05")
    expect(pooledDate("Tue Jun 1", "2027-06-02 01:30:00.000Z")).toBe("2027-06-01")
    expect(pooledDate("Thu Dec 31", "2027-01-01 03:00:00.000Z")).toBe("2026-12-31")
    expect(pooledDate("", "2027-06-02 01:30:00.000Z")).toBe("2027-06-02")
    expect(pooledDate("Tue Jun 1", "")).toBe("")
  })
  it("adds a result and leaves the league data alone when there is nothing to add", () => {
    const s = league()
    expect(withPooled(s, [row("a")], AFTER).games.map((g) => [g.id, g.date, g.winner])).toEqual([["a", "2027-06-01", "A"]])
    expect(withPooled(s, [], AFTER)).toBe(s)
    expect(withPooled(s, [row("old", { date: "Sun Aug 16", created: "2026-08-17 00:01:26.694Z" })], AFTER)).toBe(s)
    expect(withPooled(s, [row("live", { statsLive: true })], AFTER)).toBe(s)
    expect(s.games).toEqual([])
  })
  it("counts a game once: by id, or by the same teams on the same day", () => {
    expect(withPooled(league([game("a")]), [row("a")], AFTER).games).toHaveLength(1)
    const intel = league([game("intel-1", { teamA: ["evan", "adam"], teamB: ["zach", "ben"], winner: "B" })])
    expect(withPooled(intel, [row("a")], AFTER)).toBe(intel)
    // Three games between the same teams, one of them already here: the one with the same winner is that game.
    const three = withPooled(league([game("intel-1", { winner: "B" })]), [row("a"), row("b", { winner: "B", created: "2027-06-01 23:30:00.000Z" }), row("c", { created: "2027-06-01 23:50:00.000Z" })], AFTER)
    expect(three.games.map((g) => g.id)).toEqual(["intel-1", "a", "c"])
    // The league's copy of game one, by id, does not stand for game two as well.
    expect(withPooled(league([game("a")]), [row("a"), row("b")], AFTER).games.map((g) => g.id)).toEqual(["a", "b"])
  })
  it("brings the baskets of a game scored live, and none of its other taps", () => {
    const t = Date.parse("2027-06-01T23:12:00Z")
    const g = gameFromPooled(row("a", { target: 16, stats: [{ id: "s1", player: "ben", team: "A", action: "fg3_make", at: t }, { id: "s2", player: "adam", team: "B", action: "fg2_miss", at: t + 1 }, { id: "s3", player: "zach", team: "A", action: "fs_make", at: t + 9 }] }))!
    expect(g.liveScores).toEqual([{ pid: "ben", points: 3, bid: "s1", at: t }, { pid: "zach", points: 1, bid: "s3", at: t + 9 }])
    expect(g.liveTarget).toBe(16)
    expect(g.startedAt).toBe("2027-06-01T23:10:00.000Z")
  })
  it("names someone new from Poolean's roster", () => {
    const s = withPooled(league(), [row("a", { teamB: ["adam", "g-new"] })], AFTER, { "g-new": "Newcomer" })
    expect(s.players.at(-1)).toMatchObject({ id: "g-new", name: "Newcomer" })
  })
  it("saves none of it, except a game the editor changed", () => {
    const s = withPooled(league([game("x", { date: "2027-05-01" })]), [row("a", { teamB: ["adam", "g-new"] }), row("b")], AFTER)
    expect(dropPooled(s).games.map((g) => g.id)).toEqual(["x"])
    expect(dropPooled(s).players).toHaveLength(4)
    const same = settlePooled(s, structuredClone(s))
    expect(same.games.map((g) => g.id)).toEqual(["x"])
    const edited = settlePooled(s, { ...s, games: s.games.map((g) => (g.id === "a" ? { ...g, videoUrl: "https://v" } : g)) })
    expect(edited.games.map((g) => g.id)).toEqual(["x", "a"])
    expect(JSON.stringify(edited)).not.toContain("fromPoolean")
    expect(edited.players.map((p) => p.id)).toContain("g-new")
    // Once saved it is an ordinary game, still counted once.
    expect(withPooled(edited, [row("a"), row("b")], AFTER).games.map((g) => g.id)).toEqual(["x", "a", "b"])
  })
  it("reaches the leaderboard: the win, and the points of a game scored live", () => {
    setFilters({ imbalanced: true, outliers: true, currentRules: false })
    const at = Date.parse("2027-06-01T23:12:00Z")
    const stats = [["ben", "A", "fg3_make"], ["zach", "A", "fg2_make"], ["adam", "B", "fg2_make"], ["ben", "A", "fg3_make"]].map(([player, team, action], i) => ({ id: `s${i}`, player, team, action, at: at + i }))
    const s = withPooled(league(), [row("a", { stats }), row("b", { created: "2027-06-01 23:50:00.000Z", winner: "B" })], AFTER)
    expect(boardSeasons(s)[0]).toBe("2027")
    expect(rankBoard(s, "wins", "2027").find((r) => r.id === "ben")).toMatchObject({ value: 1, sample: "1-1" })
    // 6 of the game's 10 points, in a game a normal one's 25 points would stretch to 15.
    const ppg = rankBoard(s, "ppg", "2027").find((r) => r.id === "ben")!
    expect(ppg.value).toBeCloseTo(15)
    expect(ppg.sample).toBe("1 scored game")
    expect(rankBoard(s, "fgPct", "2027").find((r) => r.id === "ben")).toBeUndefined()
  })
})
