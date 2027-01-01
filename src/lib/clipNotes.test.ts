import { describe, expect, it } from "vitest"
import { captionFor, clipTitle, clipWhat, likeness, notePlayers, noteTerms } from "@/lib/clips"
import type { PooleanState } from "@/lib/types"

const state = { players: [{ id: "z", name: "Zach" }, { id: "l", name: "Lukas" }, { id: "b", name: "Ben" }, { id: "a", name: "Adam" }] } as unknown as PooleanState

describe("the editor's notes decide where a clip goes", () => {
  it("reads variants and synonyms as one thing", () => {
    expect(noteTerms("Zach slams it")).toContain("dunk")
    expect(noteTerms("posterizes Sean")).toContain("dunk")
    expect(noteTerms("Ben money from 3")).toContain("three")
    expect(noteTerms("lukas with a put back slam")).toEqual(expect.arrayContaining(["putback", "dunk"]))
    expect(noteTerms("adam puts it into his own rim")).not.toContain("putback")
    expect(noteTerms("Zach 360 dunk")).toContain("360")
  })
  it("counts the note well above the shot log's label", () => {
    const said = noteTerms("Zach has been dunking on everyone")
    expect(likeness({ label: "Bucket", note: "Zach slam" }, said)).toBeGreaterThan(likeness({ label: "Dunk" }, said))
  })
  it("adds named players to the clip, rough for whoever is on the wrong end", () => {
    expect(notePlayers(state, { note: "Ian dunks on lukas", playerId: "i" })).toEqual({ who: ["l"], rough: ["l"] })
    expect(notePlayers(state, { note: "Ben assist to zach 3", playerId: "z" })).toEqual({ who: ["b"], rough: [] })
    expect(notePlayers(state, { note: "then zach airs a 3", playerId: "z" }).rough).toEqual(["z"])
    expect(notePlayers(state, { note: "Ian dunks on lukas", playerId: "i" }, { l: "good" }).rough).toEqual([])
    expect(notePlayers(state, { note: "Alex assist into adam 3", playerId: "a" }).rough).toEqual([])
  })

  it("takes a shared first name as the one who was in the game", () => {
    const two = { players: [{ id: "mt", name: "Michael T" }, { id: "mk", name: "Michael K" }, { id: "i", name: "Ian" }, { id: "z", name: "Zach" }], games: [{ id: "g", teamA: ["mt", "i"], teamB: ["z"] }, { id: "h", teamA: ["i"], teamB: ["z"] }] } as unknown as typeof state
    expect(notePlayers(two, { note: "ian throws it into michael", playerId: "z", gameId: "g" }).who).toEqual(["mt", "i"])
    expect(notePlayers(two, { note: "ian throws it into michael", playerId: "z", gameId: "h" }).who).toEqual(["i"])
    expect(notePlayers(two, { note: "Michael misses", playerId: "mt", gameId: "g" }).who).toEqual([])
  })
})

describe("captions", () => {
  it("show only while the note reads the same", () => {
    expect(captionFor("g7ko31w6njargwe", "1011|g-ian", "Ian dunks on Lukas")).toBe("Ian dunks on Lukas")
    expect(captionFor("g7ko31w6njargwe", "1011|g-ian", "Ian dunks on Lukas again")).toBeUndefined()
    expect(captionFor("g7ko31w6njargwe", "1011|g-ian")).toBeUndefined()
  })
  it("fall back to the label and player", () => {
    expect(clipTitle(state, { label: "Dunk", playerId: "z" })).toBe("Dunk, Zach")
    expect(clipTitle(state, { label: "Dunk", playerId: "z", caption: "Zach dunks" })).toBe("Zach dunks")
    expect(clipWhat({ label: "Dunk" })).toBe("Dunk")
  })
})
