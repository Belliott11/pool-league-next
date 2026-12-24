/// <reference types="node" />
import { readFileSync, writeFileSync } from "node:fs"
import { describe, it } from "vitest"
import { gameClips, type Clip } from "@/lib/clips"
import { seasonState } from "@/lib/offseason"
import { clipCutKey, cutKey, cutPath, cutWindow, reelWindow } from "@/lib/clipCuts"
import { filmCuts } from "@/lib/filmCut"
import { isFilmed } from "@/lib/filmed"
import { playValues } from "@/lib/epa"
import { clipId } from "@/lib/clipShare"
import { mixtapePlays } from "@/lib/mixtape"
import { playerName } from "@/lib/players"
import { nightOrder } from "@/lib/fatigue"
import { nightClose, nightOpen, playCall } from "@/lib/reelCalls"
import type { PooleanState } from "@/lib/types"
import { gameVideoUrl, isDirectVideoUrl } from "@/lib/video"

// Step one of `npm run cut-clips` (scripts/cut-clips.mjs): lists the stretch of recording every clip on the site plays, from the league
// data in CLIP_STATE, into CLIP_PLAN. Skipped in a normal test run.
const TRAILER_PLAYS = 8
const MIXTAPE_PLAYS = 6
const MIXTAPE_MIN = 3
const NIGHT_PLAYS = 6
const NIGHT_MIN = 3
// Every play, bad looks and rough ones included (asked 2026-12-11: "forget my previous directive about not showing bad ones because many
// times they are funny"): bestClips' ranking without its rough filter, for the trailer and night reels (mixtapes keep the filter since 2026-12-15). bestClips itself is in
// Poolean's shared copy, so it stays as it is.
function anyClips(state: PooleanState, opts: { pid?: string; gameIds?: string[]; limit?: number; perGame?: number }): Clip[] {
  const { pid, gameIds, limit = 3, perGame = 2 } = opts
  let pool = state.games
    .filter((g) => !gameIds || gameIds.includes(g.id))
    .flatMap((g) => gameClips(state, g))
    .filter((c) => !pid || c.playerId === pid || !!c.who?.includes(pid))
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) || a.time - b.time)
  const out: Clip[] = []
  const count = (f: (c: Clip) => boolean) => out.filter(f).length
  while (out.length < limit && pool.length) {
    const open = pool.filter((c) => count((o) => o.gameId === c.gameId) < perGame && !out.some((o) => o.gameId === c.gameId && Math.abs(o.time - c.time) <= 3))
    if (!open.length) break
    const worth = (c: Clip) => c.score + (c.marked ? 100 : c.reviewed ? 60 : 0) - (pid ? 5 : 2) * count((o) => o.kind === c.kind) - 1.5 * count((o) => o.playerId === c.playerId)
    const pick = open.reduce((best, c) => (worth(c) > worth(best) ? c : best))
    out.push(pick)
    pool = pool.filter((c) => c !== pick)
  }
  return out
}

const stateFile = process.env.CLIP_STATE
const planFile = process.env.CLIP_PLAN
describe.skipIf(!stateFile || !planFile)("clip cut plan", () => {
  it("lists every clip's cut", () => {
    const state = JSON.parse(readFileSync(stateFile!, "utf8")) as PooleanState
    type Entry = { key: string; url: string; start: number; end: number; id: string; time: number; title: string; score: number; shareable: boolean; follow: ReturnType<typeof cutPath>; date: string; frameX: number | null; still: boolean; film?: boolean }
    const plan = new Map<string, Entry>()
    for (const g of state.games) {
      const url = gameVideoUrl(state, g)
      if (!isDirectVideoUrl(url)) continue
      for (const c of gameClips(state, g)) {
        const w = cutWindow(c)
        const key = clipCutKey(url, c) // with the follow tag when the clip is followed
        const id = clipId(cutKey(url, w)) // share links stay the same whether or not a clip is followed
        // The picture for a share link is the moment of the play; where two clips share a cut, the better one names it.
        const prev = plan.get(key)
        if (!prev || c.score > prev.score) plan.set(key, { key, url: url.split("#")[0], ...w, id, follow: cutPath(c), date: c.date, frameX: c.frame && c.frame.z > 1.02 ? c.frame.x : null, still: c.kind === "still", time: c.time, title: c.caption ?? `${c.kind === "marked" ? "Highlight" : c.kind === "still" ? "Moment" : c.label}, ${playerName(state, c.playerId)}`, score: c.score, shareable: true })
      }
    }
    // Every filmed shot and live-ball turnover with a video time that no clip's cut holds, for the film viewer only (filmCut.ts): a cut, its light copy and a
    // picture, never offered as a clip or for sharing (`film`).
    const recordings = new Map<string, PooleanState["games"]>()
    for (const g of state.games) {
      const url = gameVideoUrl(state, g).split("#")[0]
      if (isFilmed(g) && isDirectVideoUrl(url)) recordings.set(url, [...(recordings.get(url) ?? []), g])
    }
    for (const [url, games] of recordings) {
      const plays = playValues(state, games.map((g) => g.id)).filter((p) => p.t !== null)
      for (const t of filmCuts(url, plays.map((p) => p.t!), [...plan.keys()])) {
        const w = cutWindow({ time: t })
        const key = cutKey(url, w)
        plan.set(key, { key, url, ...w, id: clipId(key), follow: null, date: plays.find((p) => p.t === t)!.date, frameX: null, still: false, time: t, title: "", score: 0, shareable: false, film: true })
      }
    }
    writeFileSync(planFile!, JSON.stringify([...plan.values()], null, 1))
    // What a reel's caption needs for one play: its cut, the moment of the play in the cut, what and who, and the date.
    const toPlay = (c: Clip) => {
      const g = state.games.find((x) => x.id === c.gameId)!
      const url = gameVideoUrl(state, g)
      if (!isDirectVideoUrl(url)) return null
      // The reel's own stretch of the recording (reelWindow), with the follow camera over that stretch, so a tight trim on the clip
      // does not cut the play short in the reel. `key` stays the clip's cut, which says whether the play is ready.
      const rw = reelWindow(c)
      return { key: clipCutKey(url, c), url: url.split("#")[0], reel: rw, reelFollow: cutPath(c, rw), x: c.frame && c.frame.z > 1.02 ? c.frame.x : null, at: Math.round((c.time - rw.start) * 100) / 100, label: c.caption ?? (c.kind === "marked" ? "Highlight" : c.label), player: playerName(state, c.playerId), described: !!c.caption, date: c.date, call: playCall(state, c) }
    }
    // The season trailer: the season's best plays (marked and kept highlights first), at most two from a game, bad looks and rough plays
    // included (asked 2026-12-11), in the order they happened.
    if (process.env.CLIP_TRAILER) {
      const top = anyClips(seasonState(state), { limit: 20, perGame: 2 }).filter((c) => c.kind !== "still").slice(0, TRAILER_PLAYS)
      // Each with what the trailer's caption needs: the moment of the play in the cut, who and what, and the date.
      const plays = top
        .sort((x, y) => x.date.localeCompare(y.date) || x.time - y.time)
        .map(toPlay)
        .filter((k) => !!k)
      writeFileSync(process.env.CLIP_TRAILER, JSON.stringify(plays))
    }
    // Player mixtapes: each player's own best plays of the season (up to MIXTAPE_PLAYS, two from a game at most, only moments that go well
    // for them since 2026-12-15, no stills; mixtapePlays), in the order they happened, for anyone with at least MIXTAPE_MIN.
    if (process.env.CLIP_MIXTAPES) {
      const season = seasonState(state)
      const tapes = state.players
        .map((pl) => {
          const plays = mixtapePlays(season, pl.id, MIXTAPE_PLAYS)
            .sort((x, y) => x.date.localeCompare(y.date) || x.time - y.time)
            .map(toPlay)
            .filter((k) => !!k)
          return { pid: pl.id, name: pl.name, plays }
        })
        .filter((t) => t.plays.length >= MIXTAPE_MIN)
      writeFileSync(process.env.CLIP_MIXTAPES, JSON.stringify(tapes))
    }
    // The night in 60 seconds: each filmed night's best plays (up to NIGHT_PLAYS, two from a game at most, none that goes badly for anyone,
    // no stills), in the order they happened, for any night with at least NIGHT_MIN.
    if (process.env.CLIP_NIGHTS) {
      const dates = [...new Set(state.games.filter((g) => !g.test && !g.liveInProgress).map((g) => g.date))].sort()
      const nights = dates
        .map((date) => {
          const order = nightOrder(state, date).map((g) => g.id) // the games in the order they were played
          const plays = anyClips(state, { gameIds: order, limit: 30, perGame: 2 })
            .filter((c) => c.kind !== "still")
            .slice(0, NIGHT_PLAYS)
            .sort((x, y) => order.indexOf(x.gameId) - order.indexOf(y.gameId) || x.time - y.time)
            .map(toPlay)
            .filter((k) => !!k)
          // What the commentary says over the title card and the end card (reelCalls.ts); each play carries its own `call`.
          return { date, plays, open: nightOpen(date), close: nightClose }
        })
        .filter((n) => n.plays.length >= NIGHT_MIN)
      writeFileSync(process.env.CLIP_NIGHTS, JSON.stringify(nights))
    }
  })
})
