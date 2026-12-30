import { existsSync, readFileSync } from "node:fs"
import { beforeAll, describe, expect, it, vi } from "vitest"
import type { Game, PooleanState } from "./types"
import type { Ctx, Play, ShotPlay, TovPlay } from "./voicePlay"

let v: typeof import("./voicePlay")
beforeAll(async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  v = await import("./voicePlay")
})
const NAMES: Record<string, string> = { zach: "Zach", ben: "Ben", adam: "Adam", ian: "Ian", evan: "Evan", lukas: "Lukas", mt: "Michael T", mk: "Michael K" }
const game = (a = ["zach", "ben", "adam"], b = ["ian", "evan", "lukas"]): Game => ({ id: "g", date: "2026-08-10", teamA: a, teamB: b, stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] })
const NEAR = { x: 50, y: 20 }, FAR = { x: 50, y: 80 }
const ctx = (over: Partial<Ctx> = {}): Ctx => {
  const g = over.game ?? game()
  return { game: g, players: [...g.teamA, ...g.teamB].map((id) => ({ id, name: NAMES[id] })), spot: NEAR, guarding: () => [], ...over }
}
const hear = (t: string, c = ctx()) => {
  const r = v.parsePlay(t, c)
  if (!r.ok) throw new Error(`${t}: ${r.why}`)
  return r
}
const shot = (t: string, c?: Ctx) => hear(t, c).play as ShotPlay

describe("a shot said in one sentence", () => {
  it("reads who, the pass, the defender, the kind and the result", () => {
    const r = hear("Zach good off Ben Ian heavy catch and shoot", ctx({ spot: FAR }))
    expect(r.asks).toEqual([])
    expect(r.play).toMatchObject({ scorerId: "zach", points: 3, made: true, passerId: "ben", defenderIds: ["ian"], contest: "heavy", shotType: "catchAndShoot", catchAndShoot: true })
  })
  it("reads the rebound from words on either side of the name", () => {
    for (const t of ["Adam drive miss Evan beat Lukas rebound", "Adam drive miss Evan beat rebound Lukas", "Adam beats Evan on the drive misses rebound by Lukas", "Adam drives past Evan no good Lukas board"])
      expect(shot(t), t).toMatchObject({ scorerId: "adam", made: false, shotType: "drive", defenderIds: ["evan"], contest: "beat", rebounderId: "lukas", passerId: null })
  })
  it("tells a rebound battle from guarding the shot", () => {
    expect(shot("Zach miss Ian medium catch rebound Ben over Lukas")).toMatchObject({ defenderIds: ["ian"], rebounderId: "ben", contesterIds: ["lukas"] })
    expect(shot("Zach catch miss open rebound Ben over Ian")).toMatchObject({ contest: "none", rebounderId: "ben", contesterIds: ["ian"] })
    expect(shot("Zach over Ian heavy good")).toMatchObject({ defenderIds: ["ian"], contesterIds: [], made: true })
  })
  it("one player can do two things", () => {
    expect(shot("Zach miss off Ben Ian heavy rebound")).toMatchObject({ defenderIds: ["ian"], rebounderId: "ian" })
    expect(shot("Zach miss Ian heavy block Lukas rebound")).toMatchObject({ defenderIds: ["ian"], blockerId: "ian", rebounderId: "lukas" })
    expect(shot("Zach drive blocked by Ian Evan rebound")).toMatchObject({ made: false, blockerId: "ian", defenderIds: ["ian"], contest: "heavy", rebounderId: "evan" })
    expect(shot("Zach miss open gets his own rebound")).toMatchObject({ contest: "none", rebounderId: "zach" })
    expect(shot("Zach miss Ian light Zach rebound")).toMatchObject({ rebounderId: "zach", defenderIds: ["ian"] })
  })
  it("two defenders, a heave out of bounds, a dunk, a free throw", () => {
    expect(shot("Zach good Ian and Evan heavy drive").defenderIds).toEqual(["ian", "evan"])
    expect(shot("Alex heave out of bounds".replace("Alex", "Ben"), ctx({ spot: FAR }))).toMatchObject({ scorerId: "ben", made: false, out: true, shotType: "deepHeave", points: 3 })
    expect(shot("Zach dunk good off Adam wide open")).toMatchObject({ dunk: true, made: true, passerId: "adam", contest: "none" })
    expect(hear("Zach free throw good", ctx({ spot: null }))).toMatchObject({ play: { points: 1, made: true }, asks: [] })
  })
  it("held it, and a drive off a pass is not one motion", () => {
    expect(shot("Zach good off Ben Ian medium held it")).toMatchObject({ shotType: "catchAndShoot", catchAndShoot: false })
    expect(shot("Zach good off Ben Ian medium drive")).toMatchObject({ shotType: "drive", catchAndShoot: false })
  })
  it("in and out and rims out are misses, not out of bounds", () => {
    for (const t of ["Zach in and out Ian light Evan rebound", "Zach rims out Ian light Evan rebound"]) expect(shot(t), t).toMatchObject({ made: false, out: false, rebounderId: "evan" })
  })
  it("forgives how the phone writes names", () => {
    expect(shot("Zack good off been een heavy catch")).toMatchObject({ scorerId: "zach", passerId: "ben", defenderIds: ["ian"] })
    expect(shot("Lucas miss even rebound atom light heave")).toMatchObject({ scorerId: "lukas", rebounderId: "evan", defenderIds: ["adam"] })
  })
})

describe("what it does when unsure", () => {
  it("asks for what was not said, and each answer settles it", () => {
    const c = ctx()
    let r = hear("Zach miss", c)
    let play: Play = r.play
    expect(r.asks.map((a) => a.q)).toEqual(["Who was guarding?", "Where did it go?", "What kind of shot?"])
    for (let i = 0; i < 6; i++) {
      const asks = v.asksFor(play, c)
      if (!asks.length) break
      play = asks[0].options[0].play
    }
    expect(v.asksFor(play, c)).toEqual([])
    r = hear("Zach Ian heavy drive", c)
    expect(r.asks).toMatchObject([{ q: "Good or a miss?", must: true }])
  })
  it("takes the defender from the matchups list but asks how close", () => {
    const r = hear("Zach good drive", ctx({ guarding: () => ["evan"] }))
    expect(r.play).toMatchObject({ defenderIds: ["evan"], contest: null })
    expect(r.asks[0].q).toBe("How close was Evan?")
    expect(shot("Zach good drive open", ctx({ guarding: () => ["evan"] }))).toMatchObject({ defenderIds: [], contest: "none" })
  })
  it("adds to and corrects the play on screen", () => {
    const c = ctx()
    const base = hear("Zach miss off Ben Ian heavy catch Evan rebound", c).play
    const fix = (t: string) => hear(t, { ...c, base }).play
    expect(fix("light")).toMatchObject({ contest: "light", defenderIds: ["ian"], rebounderId: "evan", passerId: "ben" })
    expect(fix("Lukas rebound")).toMatchObject({ rebounderId: "lukas", defenderIds: ["ian"], contest: "heavy" })
    expect(fix("off Adam")).toMatchObject({ passerId: "adam" })
    expect(fix("Evan medium")).toMatchObject({ defenderIds: ["evan"], contest: "medium" })
    expect(fix("good")).toMatchObject({ made: true, rebounderId: null })
    expect(fix("out of bounds")).toMatchObject({ out: true, rebounderId: null })
    expect(fix("open")).toMatchObject({ contest: "none", defenderIds: [] })
  })
  it("refuses what cannot be", () => {
    const why = (t: string, c = ctx()) => { const r = v.parsePlay(t, c); return r.ok ? "" : r.why }
    expect(why("Zach good off Ian")).toMatch(/other team/)
    expect(why("Zach miss blocked by Ben")).toMatch(/Zach's team/)
    expect(why("Zach three good Ian light")).toMatch(/inside the 3-point line/)
    expect(why("something else")).toMatch(/player/)
    expect(why("Michael good", ctx({ game: game(["mt", "mk"], ["ian", "evan"]) }))).toMatch(/Which Michael/)
    expect(shot("Michael tee good off Michael K open catch", ctx({ game: game(["mt", "mk"], ["ian", "evan"]) }))).toMatchObject({ scorerId: "mt", passerId: "mk" })
  })
})

describe("turnovers, steals and fouls", () => {
  const lost = (t: string) => hear(t, ctx({ spot: null })).play as TovPlay
  it("knows who lost it and who took it", () => {
    for (const t of ["Zach bad pass Ian steal", "Ian steals it from Zach bad pass", "Zach bad pass stolen by Ian"]) expect(lost(t), t).toEqual({ kind: "tov", playerId: "zach", opponentId: "ian", steal: true, type: "badPass" })
    expect(lost("Zach lost the handle")).toMatchObject({ playerId: "zach", opponentId: null, steal: false, type: "lostHandle" })
    expect(lost("Zach stripped by Ian")).toMatchObject({ playerId: "zach", opponentId: "ian", steal: false, type: "stripped" })
    expect(lost("Ian strips Zach")).toMatchObject({ playerId: "zach", opponentId: "ian", type: "stripped" })
    expect(hear("Ian fouls Zach", ctx({ spot: null })).play).toEqual({ kind: "pf", playerId: "ian", opponentId: "zach" })
    expect(hear("Zach fouled by Ian", ctx({ spot: null })).play).toEqual({ kind: "pf", playerId: "ian", opponentId: "zach" })
  })
  it("saves a steal with its turnover and how it was lost", () => {
    const g = v.savePlay(game(), lost("Zach bad pass Ian steal"), null, 12)
    expect(g.stealEvents).toMatchObject([{ playerId: "ian", opponentId: "zach", videoTime: 12 }])
    expect(g.turnoverEvents).toMatchObject([{ playerId: "zach", opponentId: "ian", turnoverType: "badPass", stealEventId: g.stealEvents[0].id }])
  })
})

// Every play already logged by hand, said out loud in a few different orders, has to come back as the same play.
const LIVE = "public/test-data.json"
describe.skipIf(!existsSync(LIVE))("the plays already logged", () => {
  it("rebuild the same games", () => {
    const raw = JSON.parse(readFileSync(LIVE, "utf8")) as PooleanState & { data?: PooleanState }
    const state = raw.data ?? raw
    const wrong: string[] = []
    let shots = 0, others = 0
    for (const g of state.games.filter((x) => x.scoringEvents.length)) {
      const all = [...g.teamA, ...g.teamB].map((id) => ({ id, name: state.players.find((p) => p.id === id)!.name }))
      const nm = (id: string) => { const n = all.find((p) => p.id === id)!.name; const f = n.split(" ")[0]; return all.filter((p) => p.name.split(" ")[0] === f).length > 1 ? n : f }
      const blank = { ...structuredClone(g), scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] } as Game
      // The form no longer keeps a second kind on a dunk, and asks about one motion only on a closely guarded catch and shoot.
      const strip = (x: Game) => JSON.stringify([
        x.scoringEvents.map(({ id: _i, turnoverEventId, contestChecked: _c, shotType, ...e }) => ({ ...e, out: !!turnoverEventId, shotType: e.dunk ? null : (shotType ?? null), dunk: !!e.dunk, defenderIds: [...(e.defenderIds ?? [])].sort(), catchAndShoot: !e.dunk && shotType === "catchAndShoot" && (e.contestLevel === "medium" || e.contestLevel === "heavy") ? (e.catchAndShoot ?? null) : null, passerId: e.passerId ?? "none", shotLocation: e.shotLocation })).map((e) => Object.fromEntries(Object.entries(e).sort())),
        x.turnoverEvents.map((t) => [t.playerId, t.missEventId ? null : (t.opponentId ?? null), t.turnoverType ?? null, !!t.stealEventId, !!t.missEventId]),
      ])
      g.scoringEvents.forEach((e, i) => {
        if (!e.shotLocation && e.points !== 1) return
        shots++
        const c: Ctx = { game: blank, players: all, spot: e.shotLocation ?? null, guarding: () => [] }
        const made = e.made !== false
        const motion = e.catchAndShoot === false && e.shotType === "catchAndShoot" ? "held it" : ""
        const type = e.points === 1 ? "free throw" : [e.dunk ? "dunk" : "", motion || ({ catchAndShoot: "catch and shoot", drive: "drive", move: "move", deepHeave: "heave" }[e.shotType ?? ""] ?? "")].filter(Boolean).join(" ")
        const pass = e.passerId && e.passerId !== "none" ? `off ${nm(e.passerId)}` : ""
        const d = e.defenderIds ?? []
        const level = e.contestLevel && e.contestLevel !== "none" ? e.contestLevel : ""
        const guard = d.length ? `${d.map(nm).join(" and ")} ${level}` : "open"
        const block = e.blockerId ? `blocked by ${nm(e.blockerId)}` : ""
        const reb = e.rebounderId ? (i % 2 ? `rebound ${nm(e.rebounderId)}` : `${nm(e.rebounderId)} rebound`) + (e.reboundContesterIds?.length ? ` over ${e.reboundContesterIds.map(nm).join(" and ")}` : "") : ""
        const res = made ? "good" : "miss"
        const end = e.turnoverEventId ? "out of bounds" : reb
        const s = nm(e.scorerId)
        for (const words of [[s, res, pass, guard, type, block, end], [s, type, pass, guard, res, block, end], [s, type, res, guard, pass, block, end]]) {
          const said = words.filter(Boolean).join(" ")
          const r = v.parsePlay(said, c)
          const want = { ...blank, scoringEvents: [e], turnoverEvents: g.turnoverEvents.filter((t) => t.missEventId === e.id) }
          if (!r.ok) wrong.push(`${said} -> ${r.why}`)
          else if (strip(v.savePlay(blank, r.play, c.spot, e.videoTime ?? null)) !== strip(want as Game)) wrong.push(`${said} -> ${v.playLine(r.play, c)}`)
        }
      })
      for (const t of g.turnoverEvents.filter((x) => !x.missEventId)) {
        others++
        const c: Ctx = { game: blank, players: all, spot: null, guarding: () => [] }
        const type = { badPass: "bad pass", lostHandle: "lost handle", stripped: "stripped", decisionError: "bad decision", driveError: "travel", other: "other turnover" }[t.turnoverType ?? ""] ?? "turnover"
        const said = `${nm(t.playerId)} ${type}${t.opponentId ? ` ${nm(t.opponentId)}${t.stealEventId ? " steal" : ""}` : ""}`
        const r = v.parsePlay(said, c)
        const want = { ...blank, turnoverEvents: [t], stealEvents: g.stealEvents.filter((x) => x.id === t.stealEventId) }
        if (!r.ok) wrong.push(`${said} -> ${r.why}`)
        else if (strip(v.savePlay(blank, r.play, null, t.videoTime ?? null)) !== strip(want as Game)) wrong.push(`${said} -> ${v.playLine(r.play, c)}`)
      }
    }
    if (wrong.length) console.log(`${shots} shots, ${others} turnovers, ${wrong.length} wrong\n${wrong.slice(0, 40).join("\n")}`)
    expect(shots + others).toBeGreaterThan(400)
    expect(wrong).toEqual([])
  })
})
