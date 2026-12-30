import { describe, expect, it } from "vitest"
import { adoptDraftRoom, mergeTeamSets } from "./draftMerge"
import type { PooleanState, SeasonTeamSet } from "./types"

const set = (over: Partial<SeasonTeamSet> = {}): SeasonTeamSet[] => [
  { id: "s", from: "2027-06-01", drafting: true, teams: [{ id: "r", name: "Red", captain: "a", members: ["a", "x"] }, { id: "b", name: "Blue", captain: "c", members: ["c", "y"] }], ...over } as SeasonTeamSet,
]
const teams = (r: string[], b: string[]) => [{ ...set()[0].teams[0], members: r }, { ...set()[0].teams[1], members: b }]
const offer = (id: string, status: string) => ({ id, from: "r", to: "b", give: ["x"], get: ["y"], at: "t", status }) as never

describe("two people changing the season teams at once", () => {
  it("keeps a captain's pick when the editor finishes the draft", () => {
    const m = mergeTeamSets(set(), set({ drafting: false }), set({ teams: teams(["a", "x", "z"], ["c", "y"]), lastPickAt: "2" }))!
    expect(m[0].drafting).toBe(false)
    expect(m[0].teams[0].members).toEqual(["a", "x", "z"])
    expect(m[0].lastPickAt).toBe("2")
  })
  it("keeps a new offer when the editor approves another trade", () => {
    const base = set({ drafting: false, offers: [offer("1", "accepted")] })
    const m = mergeTeamSets(base, set({ drafting: false, offers: [offer("1", "approved")], teams: teams(["a", "y"], ["c", "x"]) }), set({ drafting: false, offers: [offer("1", "accepted"), offer("2", "open")] }))!
    expect(m[0].offers!.map((o) => o.status)).toEqual(["approved", "open"])
    expect(m[0].teams[0].members).toEqual(["a", "y"])
  })
  it("asks when both changed the same team in different ways", () => {
    expect(mergeTeamSets(set(), set({ teams: teams(["a"], ["c", "y"]) }), set({ teams: teams(["a", "x", "z"], ["c", "y"]) }))).toBeNull()
  })
  it("asks rather than leave a player on two teams", () => {
    expect(mergeTeamSets(set(), set({ teams: teams(["a", "x", "z"], ["c", "y"]) }), set({ teams: teams(["a", "x"], ["c", "y", "z"]) }))).toBeNull()
  })
  it("does not bring back a set the editor removed", () => {
    expect(mergeTeamSets(set(), [], set())).toEqual([])
  })
  it("only steps in when nothing but the season teams changed elsewhere", () => {
    const s = (over: object) => ({ games: [], players: [], seasonTeamSets: set(), ...over }) as unknown as PooleanState
    const base = s({}), theirs = s({ seasonTeamSets: set({ teams: teams(["a", "x", "z"], ["c", "y"]) }) })
    expect(adoptDraftRoom(s({ openingNight: { date: "2027-06-01" } }), base, theirs)).toMatchObject({ openingNight: { date: "2027-06-01" }, seasonTeamSets: theirs.seasonTeamSets })
    expect(adoptDraftRoom(s({}), base, { ...theirs, games: [{ id: "g" }] } as never)).toBeNull()
    expect(adoptDraftRoom(s({}), null, theirs)).toBeNull()
  })
})
