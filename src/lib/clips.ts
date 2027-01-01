import { playerName } from "@/lib/playerName"
import type { ClipReview, Game, PooleanState } from "@/lib/types"
import type { Frame } from "@/lib/frameType"
import type { TrackPoint } from "@/lib/trackCore"
import { gameVideoUrl } from "@/lib/videoUrl"
import CAPTIONS from "@/data/clip-captions.json"

// Plays worth showing: logged moments (made shots, blocks, steals) in games that have a recording, ranked by how much they look like a
// highlight. Nothing here is new data; it reads the shot log and the video times already tagged.
export interface Clip {
  gameId: string
  date: string
  time: number // seconds into the game's video
  playerId: string
  kind: "marked" | "winner" | "still" | "lowlight" | "contested" | "dunk" | "three" | "block" | "steal" | "beat" | "shot" | "assist" | "stop" | "board"
  marked?: boolean // an editor flagged it as a good clip (a highlight on the game's reel)
  from?: number // for a marked clip, the stretch the editor cut, in seconds
  to?: number
  label: string // "Dunk", "Block on Ben"
  score: number
  note?: string // the editor's description: never shown; it decides where the clip goes (noteTerms, notePlayers)
  rule?: string // the rulebook section the editor tagged it with (ClipReview.rule)
  caption?: string // the shown line, tidied from the note by hand (src/data/clip-captions.json); only while the note is unchanged
  reviewed?: boolean // an editor looked at it and kept it
  frame?: Frame // the crop the editor set
  track?: TrackPoint[] // the path of what to follow; the zoom is frame.z
  who?: string[] // others in the shot, so it can show on their pages too
  good?: string[] // players it flatters: ranks higher for them
  rough?: string[] // players it goes badly for: shown with stories about that, never on their highlights
}

/** The kinds of play worth an editor's review: the review list shows only these unless "ordinary plays" is on, and Poolean's
 *  Clips and stills counts its "Not reviewed" from the same set (Ben, 2026-12-10: "should also only have 55 unreviewed clips"). */
export const WORTH_REVIEW: ReadonlySet<Clip["kind"]> = new Set<Clip["kind"]>(["marked", "winner", "dunk", "contested", "block", "three", "beat", "steal", "lowlight"])

const SCORE = { marked: 20, winner: 14, still: 18, contested: 5, lowlight: 8, dunk: 6, block: 5, three: 4, beat: 4, steal: 3, shot: 1, assist: 3, stop: 2, board: 2 } as const

const STEAL_SCORE_WITHIN = 10 // seconds
const hasVideo = (state: PooleanState, g: Game) => !!gameVideoUrl(state, g)

// The meaningful words in a line, for matching a headline to what a clip shows.
const STOP = new Set(["the", "and", "with", "from", "that", "this", "for", "his", "her", "their", "was", "were", "has", "have", "had", "over", "after", "into"])
export const words = (t: string) => [...new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)))]

// The editor's descriptions are never shown; they decide where a clip goes. noteTerms reads a line as the things a clip can show, so
// "slams", "dunked" and "posterizes" all match a headline's "dunk", and "3", "three" and "deep" are one thing.
const SAME: [RegExp, string][] = [
  [/^(dunk|slam|jam|poster|posteriz|stuffs?it)/, "dunk"],
  [/^(three|3|deep|trey|sniper|downtown|heave)$/, "three"],
  [/^(threes|deeps|heaves|treys)$/, "three"],
  [/^(two|2|mid|midrange)$/, "two"],
  [/^(assist|pass|dime|feed|dish|inbound)/, "pass"],
  [/^(block|stuff|swat|reject|denied)/, "block"],
  [/^(steal|stole|strip|swipe)/, "steal"],
  [/^(miss|airball|airs?$|brick|clank)/, "miss"],
  [/^(rebound|putback|board|mebound|tip)/, "putback"],
  [/^(lay|layup|finger)/, "layup"],
  [/^(hook|skyhook)/, "hook"],
  [/^(contest|defender|tough|heavily|hanging)/, "contested"],
  [/^(drive|drives|past|beat|blow)/, "drive"],
  [/^(win|winner|game)$/, "winner"],
  [/^(fall|falling|water|pool)/, "falling"],
]
const NOTE_STOP = new Set([...STOP, "him", "his", "gets", "got", "then", "right", "way", "out", "all", "one", "off", "for", "but", "the", "and", "who", "its"])
// The same notes and labels are read again for every candidate in every pick, so each text's words are kept (they depend on the text
// alone). Bounded so a long session cannot grow it without end.
const termsMemo = new Map<string, string[]>()
export function noteTerms(t: string): string[] {
  let hit = termsMemo.get(t)
  if (!hit) {
    if (termsMemo.size > 2000) termsMemo.clear()
    termsMemo.set(t, (hit = workTerms(t)))
  }
  return hit
}
function workTerms(t: string): string[] {
  const out = new Set<string>()
  for (const raw of t.toLowerCase().replace(/\bput\s*backs?\b/g, "putback").match(/[a-z]+|\d+/g) ?? []) {
    if (NOTE_STOP.has(raw) || (raw.length < 3 && !/\d/.test(raw))) continue
    const syn = SAME.find(([re]) => re.test(raw))
    out.add(syn ? syn[1] : raw.replace(/(ing|ed|es|s)$/, "") || raw)
  }
  return [...out]
}
// How much a clip looks like a line: what the editor wrote counts five times what the shot log calls it.
export const likeness = (c: Pick<Clip, "label" | "note">, said: string[]) =>
  5 * (c.note ? noteTerms(c.note).filter((w) => said.includes(w)).length : 0) + noteTerms(c.label).filter((w) => said.includes(w)).length

// Who a note puts in the clip besides its player, and who it goes badly for: named on the wrong end of the play ("dunks on Lukas",
// "posterizes Sean", "past a beat Alex") or missing it ("Zach airs a 3"). The editor's own good or bad marks always win.
const AGAINST = /\b(on|posteriz\w*|past|over|beat|beats)\s+(?:a\s+)?(?:beat\s+|defeated\s+)?$/
const ROUGH_AFTER = /^\s*(miss\w*|airball\w*|airs|loses|lost|throws it off|puts it into his own|almost scores on himself|thinks he)/
// A first name two players share (Michael T and Michael K, the two Logans) means the one who was in that game, and nobody when neither was.
export function notePlayers(state: PooleanState, c: Pick<Clip, "note" | "playerId"> & { gameId?: string }, looks: Record<string, string> = {}): { who: string[]; rough: string[] } {
  const who: string[] = [], rough: string[] = []
  if (!c.note) return { who, rough }
  const t = c.note.toLowerCase()
  const firstOf = (name: string) => name.split(" ")[0].toLowerCase().replace(/[^a-z]/g, "")
  const game = state.games?.find((g) => g.id === c.gameId)
  for (const p of state.players) {
    const first = firstOf(p.name)
    if (first.length < 2) continue
    const shared = state.players.some((o) => o.id !== p.id && firstOf(o.name) === first)
    if (shared && p.id !== c.playerId && !(game && [...game.teamA, ...game.teamB].includes(p.id))) continue
    const re = new RegExp(`\\b${first}(?:'?s)?\\b`, "g")
    let m: RegExpExecArray | null
    let named = false, bad = false
    while ((m = re.exec(t))) {
      named = true
      if (AGAINST.test(t.slice(0, m.index)) || ROUGH_AFTER.test(t.slice(m.index + m[0].length))) bad = true
    }
    if (!named) continue
    if (p.id !== c.playerId) who.push(p.id)
    if (bad && looks[p.id] !== "good") rough.push(p.id)
  }
  return { who, rough }
}

// The shown line for a reviewed clip: written from the editor's note in src/data/clip-captions.json, kept only while the note still reads
// the same (`of` is the note's hash), so an edited note goes back to the plain label until its caption is written again.
const noteHash = (s: string) => {
  let h = 0x811c9dc5
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return h.toString(36)
}
export function captionFor(gameId: string, key: string, note?: string): string | undefined {
  const c = (CAPTIONS as Record<string, { of: string; text: string }>)[`${gameId}|${key}`]
  return c && note?.trim() && c.of === noteHash(note.trim()) ? c.text : undefined
}
// What a clip shows, in words: its caption, else the label ("Dunk"). clipTitle adds the player to a label ("Dunk, Ben"); a caption
// already names who is in it.
export const clipWhat = (c: Pick<Clip, "caption" | "label">): string => c.caption ?? c.label
export const clipTitle = (state: PooleanState, c: Pick<Clip, "caption" | "label" | "playerId">): string => c.caption ?? `${c.label}, ${playerName(state, c.playerId)}`

// A still has its own keys, so one made from a clip's frame never overwrites that clip's review.
export const reviewKey = (c: { time: number; playerId: string; kind?: string }) => `${c.kind === "still" ? "still|" : ""}${Math.round(c.time)}|${c.playerId}`

// Every clip in one game, each tied to a player, with the editor's reviews applied: skipped ones gone, kept ones crowned and cropped.
// Kept per copy of the league data and per game: the Games home and the Player page ask for the same game's clips dozens of times
// (strips, headlines, the ticker), and the notes are read with a regular expression per player each time. Games are never changed in
// place (every save makes a new copy), so a copy's answer cannot go stale. Callers only read the list.
const clipCache = new WeakMap<PooleanState, WeakMap<Game, Clip[]>>()
const rawCache = new WeakMap<PooleanState, WeakMap<Game, Clip[]>>()
const cached = (cache: WeakMap<PooleanState, WeakMap<Game, Clip[]>>, state: PooleanState, g: Game, work: () => Clip[]): Clip[] => {
  let m = cache.get(state)
  if (!m) cache.set(state, (m = new WeakMap()))
  let out = m.get(g)
  if (!out) m.set(g, (out = work()))
  return out
}
export function gameClips(state: PooleanState, g: Game): Clip[] {
  return cached(clipCache, state, g, () => workGameClips(state, g))
}
function workGameClips(state: PooleanState, g: Game): Clip[] {
  if (!hasVideo(state, g) || g.liveInProgress) return []
  const reviews = new Map((g.clipReviews ?? []).filter((r) => !r.still).map((r) => [r.key, r]))
  // A frame an editor picked by hand is a clip in its own right, held as a still.
  const stills: Clip[] = (g.clipReviews ?? []).filter((r) => r.still && r.verdict === "keep").map((r) => reviewed({ gameId: g.id, date: g.date, time: r.still!.time, playerId: r.still!.playerId, kind: "still", label: "Still", score: SCORE.still }, r, state))
  return [...stills, ...rawClips(state, g).flatMap((c) => {
    const r = reviews.get(reviewKey(c))
    if (!r) return [c]
    if (r.verdict === "skip") return []
    return [reviewed(c, r, state)]
  })]
}

const reviewed = (c: Clip, r: ClipReview, state?: PooleanState): Clip => {
  const looks = Object.entries(r.looks ?? {})
  const said = state ? notePlayers(state, { note: r.note?.trim(), playerId: c.playerId, gameId: c.gameId }, r.looks) : { who: [], rough: [] }
  const caption = captionFor(c.gameId, r.key, r.note)
  return { ...c, ...(r.note?.trim() ? { note: r.note.trim() } : {}), ...(r.rule ? { rule: r.rule } : {}), ...(caption ? { caption } : {}), reviewed: true, frame: r.frame, ...(r.track?.length && !r.still ? { track: r.track } : {}) /* a still is one frame: never followed, even if made from a followed clip */, ...(r.from !== undefined && r.to !== undefined && r.to > r.from ? { from: r.from, to: r.to } : {}), who: [...new Set([...(r.who ?? []), ...said.who])], good: looks.filter(([, v]) => v === "good").map(([id]) => id), rough: [...new Set([...(c.rough ?? []).filter((id) => r.looks?.[id] !== "good"), ...looks.filter(([, v]) => v === "bad").map(([id]) => id), ...said.rough])] }
}

// Every candidate in one game before any review: the scorer, the blocker or the thief.
export function rawClips(state: PooleanState, g: Game): Clip[] {
  return cached(rawCache, state, g, () => workRawClips(state, g))
}
function workRawClips(state: PooleanState, g: Game): Clip[] {
  if (!hasVideo(state, g) || g.liveInProgress) return []
  const out: Clip[] = []
  const base = { gameId: g.id, date: g.date }
  // Highlights the editor marked on the game's reel come first, and an automatic clip of the same moment is dropped.
  const marked: Clip[] = (g.plays ?? [])
    .filter((p) => p.type === "highlight" && p.playerId && p.end > p.start)
    .map((p) => ({ ...base, time: p.start + Math.min(5, (p.end - p.start) / 2), from: p.start, to: Math.min(p.end, p.start + 12), playerId: p.playerId!, kind: "marked" as const, marked: true, label: "Highlight", ...(p.note?.trim() ? { note: p.note.trim() } : {}), score: SCORE.marked }))
  // A play an editor flagged as a lowlight is the same thing the other way round: a rough moment, for stories about things going badly.
  const low: Clip[] = (g.plays ?? [])
    .filter((p) => p.type === "lowlight" && p.playerId && p.end > p.start)
    .map((p) => ({ ...base, time: p.start + Math.min(5, (p.end - p.start) / 2), from: p.start, to: Math.min(p.end, p.start + 12), playerId: p.playerId!, kind: "lowlight" as const, label: "Rough moment", ...(p.note?.trim() ? { note: p.note.trim() } : {}), score: SCORE.lowlight, rough: [p.playerId!] }))
  out.push(...marked, ...low)
  const teamOf = (id: string) => (g.teamA.includes(id) ? "A" : g.teamB.includes(id) ? "B" : null)
  // The game winner: the last made basket of a close game, by the team that won it, if it put them ahead (it broke a tie or took the lead).
  let winnerId: string | null = null
  const made = g.scoringEvents.filter((e) => e.made !== false && typeof e.videoTime === "number").sort((a, b) => a.videoTime! - b.videoTime!)
  const total = { A: 0, B: 0 }
  for (const e of made) { const t = teamOf(e.scorerId); if (t) total[t] += e.points }
  const last = made.at(-1)
  const lastTeam = last ? teamOf(last.scorerId) : null
  if (last && lastTeam && total[lastTeam] > total[lastTeam === "A" ? "B" : "A"] && total[lastTeam] - total[lastTeam === "A" ? "B" : "A"] <= 3 && total[lastTeam] - last.points <= total[lastTeam === "A" ? "B" : "A"]) winnerId = last.id
  const taken = (t: number, id: string) => marked.some((m) => m.playerId === id && t >= m.from! - 3 && t <= m.to! + 3)
  for (const e of g.scoringEvents) {
    if (typeof e.videoTime !== "number") continue
    if (taken(e.videoTime, e.scorerId) || (e.blockerId && taken(e.videoTime, e.blockerId))) continue
    const made = e.made !== false
    if (e.blockerId && !made) {
      out.push({ ...base, time: e.videoTime, playerId: e.blockerId, kind: "block", label: `Block on ${playerName(state, e.scorerId)}`, score: SCORE.block })
    }
    if (!made) continue
    const heavy = e.contestLevel === "heavy" || e.contestLevel === "medium"
    const kind: Clip["kind"] = e.id === winnerId ? "winner" : e.dunk ? "dunk" : e.points === 3 ? "three" : e.contestLevel === "beat" ? "beat" : heavy ? "contested" : "shot"
    const label = e.id === winnerId ? "Game winner" : e.dunk ? "Dunk" : e.points === 3 ? (heavy ? "Contested three" : "Three") : e.contestLevel === "beat" ? "Beat the defender and finished" : heavy ? "Contested bucket" : "Bucket"
    out.push({ ...base, time: e.videoTime, playerId: e.scorerId, kind, label, score: SCORE[kind] + (heavy ? 3 : 0) + (e.assistId ? 0.5 : 0) })
  }
  // The rest of the game, so a player whose baskets are all ordinary shots still has other kinds of play on film: the pass that set up a
  // basket (the passer's clip; a pass into a dunk or a 3 counts for more), a heavily or medium contested miss (each defender's stop), and
  // an offensive rebound (a moment after the miss). Same moment as a basket's clip, so bestClips never shows both in one strip.
  for (const e of g.scoringEvents) {
    if (typeof e.videoTime !== "number" || e.points === 1) continue
    const made = e.made !== false
    if (made && e.assistId && teamOf(e.assistId) && !taken(e.videoTime, e.assistId))
      out.push({ ...base, time: e.videoTime, playerId: e.assistId, kind: "assist", label: `Assist to ${playerName(state, e.scorerId)}${e.dunk ? " for the dunk" : e.points === 3 ? " for 3" : ""}`, score: SCORE.assist + (e.dunk || e.points === 3 ? 2 : 0) + (e.contestLevel === "heavy" ? 1 : 0), who: [e.scorerId] })
    if (!made && !e.blockerId && (e.contestLevel === "heavy" || e.contestLevel === "medium"))
      for (const d of e.defenderIds ?? []) if (teamOf(d) && teamOf(d) !== teamOf(e.scorerId) && !taken(e.videoTime, d))
        out.push({ ...base, time: e.videoTime, playerId: d, kind: "stop", label: `Stop on ${playerName(state, e.scorerId)}`, score: SCORE.stop + (e.contestLevel === "heavy" ? 1 : 0) + (e.points === 3 ? 0 : 0.5) })
    if (!made && e.rebounderId && teamOf(e.rebounderId) && teamOf(e.rebounderId) === teamOf(e.scorerId) && !taken(e.videoTime, e.rebounderId))
      out.push({ ...base, time: e.videoTime + 1.5, playerId: e.rebounderId, kind: "board", label: e.rebounderId === e.scorerId ? "Grabs their own miss" : `Offensive rebound off ${playerName(state, e.scorerId)}'s miss`, score: SCORE.board })
  }
  // A steal is only a clip when the thief's team scores right after it.
  for (const s of g.stealEvents) {
    if (typeof s.videoTime !== "number" || taken(s.videoTime, s.playerId)) continue
    const t = teamOf(s.playerId)
    const goal = made.find((e) => teamOf(e.scorerId) === t && e.videoTime! > s.videoTime! && e.videoTime! - s.videoTime! <= STEAL_SCORE_WITHIN)
    if (!goal) {
      out.push({ ...base, time: s.videoTime, playerId: s.playerId, kind: "steal", label: `Steal from ${playerName(state, s.opponentId)}`, score: SCORE.steal - 1 })
      continue
    }
    out.push({ ...base, time: s.videoTime, playerId: s.playerId, kind: "steal", label: `Steal from ${playerName(state, s.opponentId)}, then ${playerName(state, goal.scorerId)} scores`, score: SCORE.steal + 2 })
  }
  // A couple of bad ones: a shot that missed and went out of bounds, for stories about things going badly.
  let oob = 0
  for (const e of g.scoringEvents) {
    if (oob >= 2) break
    if (e.made !== false || typeof e.videoTime !== "number" || !g.turnoverEvents.some((t) => t.missEventId === e.id)) continue
    out.push({ ...base, time: e.videoTime, playerId: e.scorerId, kind: "lowlight", label: "Missed shot out of bounds", score: SCORE.lowlight, rough: [e.scorerId] })
    oob++
  }
  return out
}

export const clipKey = (c: Clip) => `${c.gameId}|${c.time}|${c.playerId}`

// The best few across games (a clip an editor marked always outranks the rest), picked one at a time so the set is varied: each pick costs the next ones of the same kind of play and
// the same player a little, so a strip is not three blocks or one player's whole night. At most `perGame` from one game. `kinds`
// limits what counts, and `skip` holds clips already used elsewhere on the page.
export function bestClips(state: PooleanState, opts: { pid?: string; mood?: "bad"; about?: string; gameIds?: string[]; limit?: number; perGame?: number; kinds?: Clip["kind"][]; skip?: Set<string> } = {}): Clip[] {
  const { pid, gameIds, limit = 3, perGame = 2, kinds, skip, mood, about } = opts
  let pool = state.games
    .filter((g) => !gameIds || gameIds.includes(g.id))
    .flatMap((g) => gameClips(state, g))
    .filter((c) => (!pid || c.playerId === pid || c.who?.includes(pid)) && (mood === "bad" ? !!pid && !!c.rough?.includes(pid) : !c.rough?.some((r) => r === pid || r === c.playerId)) && (!kinds || kinds.includes(c.kind)) && !skip?.has(clipKey(c)))
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) || a.time - b.time)
  const out: Clip[] = []
  const count = (f: (c: Clip) => boolean) => out.filter(f).length
  const said = about ? noteTerms(about) : null
  while (out.length < limit && pool.length) {
    // One moment once: the pass and the basket it set up are the same few seconds of video.
    const open = pool.filter((c) => count((o) => o.gameId === c.gameId) < perGame && !out.some((o) => o.gameId === c.gameId && Math.abs(o.time - c.time) <= 3))
    if (!open.length) break
    // Earlier in the sorted pool wins a tie, so the order above still decides between equals. Each clip is scored once a round.
    const worth = (c: Clip) => (said ? 6 * likeness(c, said) : 0) + c.score + (c.marked ? 100 : c.reviewed ? 60 : 0) + (pid && c.good?.includes(pid) ? 8 : 0) - (pid ? 5 : 2) * count((o) => o.kind === c.kind) - 1.5 * count((o) => o.playerId === c.playerId)
    let pick = open[0]
    let top = worth(pick)
    for (let i = 1; i < open.length; i++) {
      const w = worth(open[i])
      if (w > top) (pick = open[i]), (top = w)
    }
    out.push(pick)
    pool = pool.filter((c) => c !== pick)
  }
  return out
}
