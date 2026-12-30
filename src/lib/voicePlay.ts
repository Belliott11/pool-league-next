// Voice stat entry (2026-12-30): one sentence about a play on film turned into the play stat entry saves. "Zach good off Ben, Ian heavy,
// catch and shoot" with the spot tapped on the court is a whole shot; "Alex bad pass, Zach steal" a turnover. Speech has no commas, so
// a player's part in the play comes from the words beside the name and from which team they are on: a teammate passed or rebounded, an
// opponent guarded, blocked or rebounded. What was not said is asked for (`asks`), never guessed, except what stat entry already fills in:
// the defender from the matchups list, 2 or 3 from the spot, no pass when none was said, and nobody contesting a rebound.
import { THREE_LINE } from "./court"
import { addShot, addTagged, editTagged } from "./statEntry"
import type { Game, ScoringEvent } from "./types"
import type { Who } from "./voiceScore"

export type Level = Exclude<NonNullable<ScoringEvent["contestLevel"]>, "none">
export type Spot = { x: number; y: number }

export interface ShotPlay {
  kind: "shot"
  scorerId: string
  points: 1 | 2 | 3
  made: boolean | null
  defenderIds: string[]
  contest: Level | "none" | null // null: not said yet
  passerId: string | null // null: made it on their own
  rebounderId: string | null
  contesterIds: string[] // on the rebound
  out: boolean
  blockerId: string | null
  shotType: string | null
  dunk: boolean
  catchAndShoot: boolean | null
}
export interface TovPlay {
  kind: "tov"
  playerId: string
  opponentId: string | null
  steal: boolean
  type: string | null
}
export interface FoulPlay {
  kind: "pf"
  playerId: string
  opponentId: string | null
}
export type Play = ShotPlay | TovPlay | FoulPlay

export interface Ask {
  q: string
  must?: boolean // cannot be saved without it
  options: { label: string; play: Play }[]
}
export type Heard = { ok: true; play: Play; asks: Ask[]; heard: string } | { ok: false; why: string; heard: string }

export interface Ctx {
  game: Game
  players: Who[] // the players in the game
  spot: Spot | null
  guarding: (shooter: string) => string[] // the matchups list at that moment
  base?: Play | null // the play on screen, when this adds to it or corrects it
}

// ---- words to tokens

// Phrases, homophones included, tried in this order. A token starting with # is a word this file knows; what is left may be a name.
const PHRASES: [string, string][] = [
  ["free rebound|easy rebound|uncontested rebound|free board|easy board", "#reb #free"],
  ["bad decision|decision error|decision|held (?:it |the ball )?too long|holds (?:it |the ball )?too long|got trapped|gets trapped|trapped", "#decisionError"],
  ["bad pass|bad path|bad past|throws it away|threw it away|bad throw|throwaway", "#badPass"],
  ["(?:lost|loses|loose|lose)(?: the| his| her| their)? (?:handle|ball|it)|fumbles?|fumbled|mishandles?|mishandled", "#lostHandle"],
  ["offensive foul|travels?|traveled|travelled|traveling|drive error|steps out|stepped out", "#driveError"],
  ["stripped by|strip by", "#stripped #by"],
  ["stripped", "#stripped"],
  ["strips|strip", "#strips"],
  ["other turnover", "#other"],
  ["turn over|turns over|turned over|turns it over|turned it over|turnover|turnovers", "#tov"],
  ["stolen by|picked off by|picked by", "#stolen"],
  ["(?:steals?|stole|steel|steels|stealing|picks off|picks it off|picked off|intercepts?|intercepted)(?: it)?(?: from| off)?", "#steal"],
  ["fouled by", "#fouledby"],
  ["foul(?:s|ed)?(?: on| by)?", "#foul"],
  ["no good|not good|no goods|rims out|rimmed out|in and out|misses|missed|missing|miss|mist|bricks?|bricked|air ?balls?|air ?balled|short", "#miss"],
  ["out of bounds|out of bound|outta bounds|goes out|went out|out", "#out"],
  ["wide open|uncontested|no contest|not contested|no defender|no one (?:on|near|guarding) (?:him|her|them)|nobody (?:on|near|guarding) (?:him|her|them)|open", "#open"],
  ["free throws?|foul shot|freebie|and one|and 1", "#1"],
  ["(?:deep |long )?(?:heaves?|heaved|heath|hieve)|full court|half court", "#heave"],
  ["three pointer|three point|3 pointer|from deep|from downtown|from three|threes?|3|tree|trey", "#3"],
  ["two pointer|2 pointer|twos?|2|deuce", "#2"],
  ["catch and (?:shoots?|shot|shooting)|catching shoot|catch|catches|caught it", "#catch"],
  ["held it|holds it|held the ball|holds the ball|held|holds", "#held"],
  ["drives?|driving|drove|driver", "#drive"],
  ["spins?|spin move|moves?|hesitation|hesi|pump fake|shot fake|step ?back|crossover", "#move"],
  ["dunks?|dunked|dunk it|slams?|slammed", "#dunk"],
  ["on (?:his|her|their) own|unassisted|self created|created it|no pass|no assist|by himself|by herself|by themself", "#solo"],
  ["(?:his|her|their) own|gets it back|got it back|himself|herself|themself", "#self"],
  ["(?:gets?|got|was|is) (?:beat|beaten|beet)|beats?|beaten|beet|beets|(?:blows?|blew|goes|went|gets|got) (?:by|past)|past", "#beat"],
  ["lightly|light|lite|like contest", "#light"],
  ["medium", "#medium"],
  ["heavily|heavy|tight|smothered|draped", "#heavy"],
  ["block(?:ed|s)? by|swatted by|rejected by", "#blockby"],
  ["blocks?|blocked|swats?|swatted|rejects?|rejected", "#block"],
  ["(?:rebounds?|rebounded|boards?) (?:by|to|for)|rebound goes to", "#rebby"],
  ["rebounds?|rebounded|re bounds?|boards?|bored", "#reb"],
  ["guarded by|defended by|contested by", "#guard"],
  ["off of|off a pass from|off a pass by|off|from|assisted by|assist by|assist from|assists?|assisted|passed by|pass from|pass by|pass|passes|feeds?|fed by|dish(?:es)?", "#pass"],
  ["over|against", "#over"],
  ["good|goods|makes|made|make|hits?|scores?|scored|drains?|drained|sinks|goes in|went in|it s in|cash|bucket|buckets", "#good"],
]
const RULES = PHRASES.map(([re, to]) => [new RegExp(`(?<![#\\w])(?:${re})(?!\\w)`, "g"), to] as const)

// How the phone writes short names it does not expect, where one letter off is not enough.
const SOUNDS: Record<string, string[]> = {
  ben: ["been", "bend", "bent", "benn", "bin", "bens", "ben's"],
  ian: ["een", "ean", "ion", "eon", "ians", "ien"],
  zach: ["zack", "zac", "zak", "sack", "jack", "zachs", "zacks", "zax"],
  sean: ["shawn", "shaun", "shown", "john"],
  evan: ["even", "heaven", "evans", "seven"],
  adam: ["atom", "at him", "adams", "madam"],
  alex: ["alexa", "alexs", "a lex", "elex"],
  reilly: ["riley", "really", "wiley", "rily"],
  viraj: ["mirage", "virage", "garage", "barrage", "veraj", "raj"],
  lukas: ["lucas", "lucus", "locus", "luke", "lukes"],
  michael: ["mike", "michaels", "mikel"],
  kayla: ["kyla", "caleb", "kaila", "cayla"],
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

const LETTERS: Record<string, string[]> = { w: ["double", "dub"], t: ["tee", "tea"], k: ["kay"], h: ["aitch", "age"], p: ["pee"], b: ["bee"], j: ["jay"], s: ["ess"], m: ["em"], c: ["see", "sea"], g: ["gee"] }

type Tok = { key: string } | { pid: string }
const isKey = (t: Tok): t is { key: string } => "key" in t

// The sentence as known words and players, in order, or the first name two players share when it was said without its letter.
function tokens(text: string, players: Who[]): { toks: Tok[]; vague: string | null } {
  let s = norm(text)
  const parts = players.map((p) => ({ id: p.id, first: norm(p.name).split(" ")[0], rest: norm(p.name).split(" ")[1] ?? "" }))
  // Two-word hearings of a name first ("at him"), only for players in the game.
  for (const p of parts) for (const alt of SOUNDS[p.first] ?? []) if (alt.includes(" ")) s = s.replace(new RegExp(`\\b${alt}\\b`, "g"), p.first)
  // An exact name is a name before it is anything else.
  const names = new Set(parts.map((p) => p.first))
  s = s.split(" ").map((w) => (names.has(w) ? `@${w}` : w)).join(" ")
  for (const [re, to] of RULES) s = s.replace(re, to)
  const words = s.split(" ").filter(Boolean)
  const toks: Tok[] = []
  let vague: string | null = null
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/^@/, "")
    if (w.startsWith("#")) {
      toks.push({ key: w.slice(1) })
      continue
    }
    const score = (first: string) =>
      w === first ? 0 : SOUNDS[first]?.includes(w) ? 0.5 : first.length >= 4 && w.length >= 3 && distance(w, first) <= (first.length >= 6 ? 2 : 1) ? distance(w, first) : 9
    const best = Math.min(9, ...parts.map((p) => score(p.first)))
    if (best === 9) continue
    const hits = parts.filter((p) => score(p.first) === best)
    if (hits.length === 1) {
      toks.push({ pid: hits[0].id })
      continue
    }
    const next = (words[i + 1] ?? "").replace(/^@/, "")
    const by = hits.filter((p) => p.rest && (next === p.rest || next === p.rest[0] || (LETTERS[p.rest[0]] ?? []).includes(next)))
    if (by.length === 1) {
      toks.push({ pid: by[0].id })
      i++
    } else vague ??= hits[0].first
  }
  return { toks, vague }
}

// ---- tokens to a play

const TOV = ["badPass", "lostHandle", "stripped", "driveError", "decisionError", "other"]
const LEVELS: Level[] = ["beat", "light", "medium", "heavy"]
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function parsePlay(text: string, ctx: Ctx): Heard {
  const heard = text.trim()
  const no = (why: string): Heard => ({ ok: false, why, heard })
  if (!norm(text)) return no("Did not catch that.")
  const { toks, vague } = tokens(text, ctx.players)
  if (vague) return no(`Which ${cap(vague)}? Say the letter too.`)
  const keys = new Set(toks.filter(isKey).map((t) => t.key))
  const has = (...k: string[]) => k.some((x) => keys.has(x))
  const base = ctx.base ?? null
  const shotWords = has("good", "miss", "catch", "heave", "dunk", "1", "2", "3", "reb", "rebby", "block", "blockby", "light", "medium", "heavy", "open")
  const loseWords = has("steal", "stolen", "strips", "tov", ...TOV)
  const kind = base ? base.kind : loseWords && !shotWords ? "tov" : has("foul", "fouledby") && !shotWords ? "pf" : "shot"
  const done = (play: Play | string): Heard => (typeof play === "string" ? no(play) : { ok: true, play, asks: asksFor(play, ctx), heard })
  if (kind === "tov") return done(lostBall(toks, ctx, base as TovPlay | null))
  if (kind === "pf") return done(foul(toks, ctx, base as FoulPlay | null))
  return done(shot(toks, ctx, base as ShotPlay | null))
}

const teamsOf = (g: Game, id: string) => {
  const mine = g.teamA.includes(id) ? g.teamA : g.teamB
  return { mates: mine.filter((p) => p !== id), opps: mine === g.teamA ? g.teamB : g.teamA }
}
const nameOf = (ctx: Ctx, id: string) => {
  const p = ctx.players.find((x) => x.id === id)
  if (!p) return "Someone"
  const first = p.name.split(" ")[0]
  return ctx.players.filter((x) => x.name.split(" ")[0] === first).length > 1 ? p.name : first
}

function lostBall(toks: Tok[], ctx: Ctx, base: TovPlay | null): TovPlay | string {
  const at = (k: string) => toks.findIndex((t) => isKey(t) && t.key === k)
  const who = toks.flatMap((t, i) => (isKey(t) ? [] : [{ pid: t.pid, i }]))
  const type = (toks.find((t) => isKey(t) && TOV.includes(t.key)) as { key: string } | undefined)?.key ?? (at("strips") >= 0 ? "stripped" : null)
  const before = (i: number) => who.filter((w) => w.i < i).at(-1)?.pid ?? null
  const after = (i: number) => who.find((w) => w.i > i)?.pid ?? null
  // Who took it, when the words say so; the other player named lost it.
  let taker: string | null = null
  if (at("stolen") >= 0) taker = after(at("stolen"))
  else if (at("steal") >= 0) taker = before(at("steal")) ?? after(at("steal"))
  else if (at("strips") >= 0) taker = before(at("strips"))
  const steal = at("steal") >= 0 || at("stolen") >= 0
  if (base && taker === null && !who.length) return { ...base, type: type ?? base.type, steal: base.steal || (steal && !!base.opponentId) }
  let loser = who.map((w) => w.pid).find((p) => p !== taker) ?? null
  // "Steal by Zach" added to a turnover already on screen, or a new name for who lost it.
  if (base && !loser) loser = base.playerId
  if (!loser) return taker ? `Who did ${nameOf(ctx, taker)} take it from?` : "Did not hear who lost the ball."
  const opp = taker ?? who.map((w) => w.pid).find((p) => p !== loser) ?? base?.opponentId ?? null
  if (opp && !teamsOf(ctx.game, loser).opps.includes(opp)) return `${nameOf(ctx, loser)} and ${nameOf(ctx, opp)} are on the same team.`
  return { kind: "tov", playerId: loser, opponentId: opp, steal: steal || !!base?.steal, type: type ?? base?.type ?? null }
}

function foul(toks: Tok[], ctx: Ctx, base: FoulPlay | null): FoulPlay | string {
  const who = toks.flatMap((t) => (isKey(t) ? [] : [t.pid]))
  const by = toks.some((t) => isKey(t) && t.key === "fouledby")
  if (!who.length) return base ?? "Did not hear who fouled."
  const [a, b] = by && who.length > 1 ? [who[1], who[0]] : by && base ? [who[0], base.opponentId] : [who[0], who[1] ?? null]
  const opp = b === a ? null : b
  if (opp && !teamsOf(ctx.game, a).opps.includes(opp)) return `${nameOf(ctx, a)} and ${nameOf(ctx, opp)} are on the same team.`
  return { kind: "pf", playerId: a, opponentId: opp }
}

type Role = "pass" | "guard" | "reb" | "block" | "over"
const ROLE: Record<string, Role> = { pass: "pass", guard: "guard", reb: "reb", rebby: "reb", block: "block", blockby: "block", over: "over" }

function shot(toks: Tok[], ctx: Ctx, base: ShotPlay | null): ShotPlay | string {
  const first = toks.findIndex((t) => !isKey(t))
  if (!base && first < 0) return "Did not hear a player in this game."
  const scorerId = base?.scorerId ?? (toks[first] as { pid: string }).pid
  const { mates, opps } = teamsOf(ctx.game, scorerId)
  const keys = new Set(toks.filter(isKey).map((t) => t.key))
  const has = (k: string) => keys.has(k)

  // Each name after the scorer, with the words since the name before it and the words up to the next one.
  const rest = base ? toks : [...toks.slice(0, first), ...toks.slice(first + 1)]
  const names = rest.flatMap((t, i) => (isKey(t) ? [] : [{ pid: t.pid, i }]))
  const between = (from: number, to: number) => rest.slice(from, to).filter(isKey).map((t) => t.key)
  let passer: string | undefined, blocker: string | undefined, rebounder: string | undefined
  const guards: string[] = [], contesters: string[] = []
  let odd = ""
  const give = (pid: string, role: Role) => {
    const mate = pid === scorerId || mates.includes(pid)
    if (role === "pass") {
      if (!mates.includes(pid)) odd ||= pid === scorerId ? "" : `${nameOf(ctx, pid)} is on the other team, so cannot be the passer.`
      else passer = pid
    } else if (role === "reb") rebounder = pid
    else if (role === "over" && rebounder) contesters.push(pid)
    else if (mate) odd ||= `${nameOf(ctx, pid)} is on ${nameOf(ctx, scorerId)}'s team.`
    else if (role === "block") blocker = pid
    else guards.push(pid)
  }
  const roleOf = (k: string): Role | undefined => (LEVELS.includes(k as Level) ? "guard" : ROLE[k])
  // Words waiting for the next name ("off", "rebound", "blocked by"), and right after the scorer "beats Evan" or "past Evan".
  let waiting: Role | undefined = between(0, names[0]?.i ?? rest.length).map(roleOf).filter(Boolean).at(-1)
  names.forEach((n, j) => {
    const next = names[j + 1]?.i
    let own = between(n.i + 1, next ?? rest.length)
    // "Lukas rebound over Ben": what follows a name is about that name, unless a word before it already said.
    if (waiting) {
      give(n.pid, waiting)
      waiting = undefined
    } else {
      const k = own.findIndex((x) => roleOf(x) && x !== "over" && x !== "blockby" && x !== "rebby" && !(x === "pass" && next !== undefined))
      if (k >= 0) {
        give(n.pid, roleOf(own[k])!)
        own = own.filter((_, i) => i !== k)
      } else if (n.pid !== scorerId) give(n.pid, mates.includes(n.pid) ? "pass" : "guard")
    }
    for (const x of own) {
      if (LEVELS.includes(x as Level) || !ROLE[x]) continue
      if (x === "block" && opps.includes(n.pid)) give(n.pid, "block")
      else if (next !== undefined) waiting = ROLE[x]
      else if (x === "reb") give(n.pid, "reb")
    }
  })
  if (odd) return odd
  if (has("self") && (has("reb") || has("rebby")) && !rebounder) rebounder = scorerId

  const level = (toks.find((t) => isKey(t) && LEVELS.includes(t.key as Level)) as { key: Level } | undefined)?.key
  const open = has("open") && !level && !guards.length
  let defenderIds = guards.length ? [...new Set(guards)] : open ? [] : blocker ? [blocker] : (base?.defenderIds ?? [])
  if (!defenderIds.length && !open && !(base && base.contest === "none" && !level)) defenderIds = ctx.guarding(scorerId).filter((d) => opps.includes(d))
  const contest = open ? "none" : (level ?? (guards.length && base?.contest === "none" ? null : base?.contest) ?? (blocker ? "heavy" : null))

  const said1 = has("1"), by = ctx.spot ? (ctx.spot.y >= THREE_LINE ? 3 : 2) : null
  const points = said1 ? 1 : (by ?? (has("3") ? 3 : has("2") ? 2 : (base?.points ?? 2)))
  if (!said1 && by && (by === 3 ? has("2") : has("3"))) return by === 3 ? "You said a 2, but the spot is past the 3-point line. Tap the spot again." : "You said a 3, but the spot is inside the 3-point line. Tap the spot again."

  const missed = has("miss") || has("out") || has("reb") || has("rebby") || !!rebounder || !!blocker
  if (has("good") && missed) return "Heard both good and a miss. Say it again."
  const made = has("good") ? true : missed ? false : (base?.made ?? null)
  const passerId = passer ?? (has("solo") ? null : (base?.passerId ?? null))
  const kindSaid = has("heave") ? "deepHeave" : has("drive") ? "drive" : has("move") ? "move" : has("catch") || has("held") ? "catchAndShoot" : null
  const shotType = kindSaid ?? base?.shotType ?? null
  // Off a pass and closely guarded, stat entry also asks whether the shot was one motion from the catch. A drive or a move never is.
  const motion = has("held") ? false : has("catch") ? true : kindSaid ? false : (base?.catchAndShoot ?? null)
  const out = made === true || rebounder ? false : has("out") || (base?.out ?? false)
  const reb = made === true || out ? null : (rebounder ?? base?.rebounderId ?? null)
  return {
    kind: "shot", scorerId, points: points as 1 | 2 | 3, made, defenderIds, contest: defenderIds.length || contest === null ? contest : contest === "none" ? "none" : contest, passerId,
    rebounderId: reb, contesterIds: reb ? (has("free") ? [] : contesters.length ? [...new Set(contesters)].filter((c) => teamsOf(ctx.game, reb).opps.includes(c)) : reb === base?.rebounderId ? base.contesterIds : []) : [],
    out, blockerId: made === true ? null : (blocker ?? base?.blockerId ?? null), shotType, dunk: has("dunk") || (base?.dunk ?? false), catchAndShoot: motion,
  }
}

// ---- what is still missing, what it reads as, and saving it

const TYPES: [string, string][] = [["catchAndShoot", "Catch and shoot"], ["drive", "Drive"], ["move", "Move"], ["deepHeave", "Deep heave"]]
const LEVEL_WORDS: Record<Level, string> = { beat: "Got beat", light: "Light", medium: "Medium", heavy: "Heavy" }

export function asksFor(p: Play, ctx: Ctx): Ask[] {
  const name = (id: string) => nameOf(ctx, id)
  if (p.kind === "tov")
    return p.type ? [] : [{ q: "How was it lost?", options: ([["badPass", "Bad pass"], ["lostHandle", "Lost handle"], ["stripped", "Stripped"], ["driveError", "Drive error"], ["decisionError", "Decision"], ["other", "Other"]] as const).map(([k, label]) => ({ label, play: { ...p, type: k } })) }]
  if (p.kind === "pf") return []
  const asks: Ask[] = []
  const { mates, opps } = teamsOf(ctx.game, p.scorerId)
  if (!ctx.spot && p.points !== 1) asks.push({ q: "Tap where the shot went up.", options: [] })
  if (p.made === null) asks.push({ q: "Good or a miss?", must: true, options: [{ label: "Good", play: { ...p, made: true } }, { label: "Miss", play: { ...p, made: false } }] })
  if (p.points === 1) return asks
  if (!p.defenderIds.length && p.contest !== "none")
    asks.push({ q: "Who was guarding?", options: [...opps.map((d) => ({ label: name(d), play: { ...p, defenderIds: [d] } })), { label: "Open", play: { ...p, contest: "none" as const } }] })
  else if (p.contest === null)
    asks.push({ q: `How close was ${p.defenderIds.map(name).join(" and ")}?`, options: [...LEVELS.map((l) => ({ label: LEVEL_WORDS[l], play: { ...p, contest: l } })), { label: "Open", play: { ...p, contest: "none" as const, defenderIds: [] } }] })
  if (p.made === false && !p.out && !p.rebounderId)
    asks.push({ q: "Where did it go?", options: [...[p.scorerId, ...mates, ...opps].map((r) => ({ label: `${name(r)} rebound`, play: { ...p, rebounderId: r } })), { label: "Out of bounds", play: { ...p, out: true } }] })
  if (!p.shotType && !p.dunk) asks.push({ q: "What kind of shot?", options: TYPES.map(([k, label]) => ({ label, play: { ...p, shotType: k, catchAndShoot: k === "catchAndShoot" } })) })
  return asks
}

/** The play as one plain line, everything that will be saved in it. */
export function playLine(p: Play, ctx: Ctx): string {
  const name = (id: string) => nameOf(ctx, id)
  if (p.kind === "pf") return `${name(p.playerId)} foul${p.opponentId ? ` on ${name(p.opponentId)}` : ""}`
  if (p.kind === "tov") {
    const t = { badPass: "bad pass", lostHandle: "lost handle", stripped: "stripped", driveError: "drive error", decisionError: "bad decision", other: "turnover" }[p.type ?? "other"]
    return `${name(p.playerId)}, ${t}${p.opponentId ? (p.steal ? `, stolen by ${name(p.opponentId)}` : `, forced by ${name(p.opponentId)}`) : ""}`
  }
  const bits = [`${name(p.scorerId)} ${p.points === 1 ? "free throw" : p.points}${p.made === null ? "" : p.made ? ", good" : ", miss"}`]
  if (p.points !== 1) {
    if (p.dunk) bits.push("dunk")
    else if (p.shotType) bits.push(TYPES.find(([k]) => k === p.shotType)![1].toLowerCase() + (p.shotType === "catchAndShoot" && p.catchAndShoot === false ? " (held it)" : ""))
    bits.push(p.passerId ? `off ${name(p.passerId)}` : "no pass")
    if (p.contest === "none") bits.push("open")
    else if (p.defenderIds.length) bits.push(`${p.defenderIds.map(name).join(" and ")}${p.contest ? ` ${LEVEL_WORDS[p.contest].toLowerCase()}` : " guarding"}`)
  }
  if (p.blockerId) bits.push(`${name(p.blockerId)} block`)
  if (p.out) bits.push("out of bounds")
  else if (p.rebounderId) bits.push(`${name(p.rebounderId)} rebound${p.contesterIds.length ? ` over ${p.contesterIds.map(name).join(" and ")}` : ""}`)
  return bits.join(", ")
}

export function savePlay(game: Game, p: Play, spot: Spot | null, videoTime: number | null): Game {
  if (p.kind === "pf") return addTagged(game, "pf", p.playerId, p.opponentId, videoTime)
  if (p.kind === "tov") {
    if (!p.steal || !p.opponentId) return addTagged(game, "tov", p.playerId, p.opponentId, videoTime, p.type)
    const g = addTagged(game, "stl", p.opponentId, p.playerId, videoTime)
    return p.type ? editTagged(g, "tov", g.turnoverEvents.at(-1)!.id, { turnoverType: p.type }) : g
  }
  const close = p.contest === "medium" || p.contest === "heavy"
  return addShot(game, {
    scorerId: p.scorerId, points: p.points, made: p.made !== false, videoTime, shotLocation: spot, shotType: p.shotType, dunk: p.dunk,
    defenderIds: p.contest === "none" ? [] : p.defenderIds, contestLevel: p.contest,
    assistId: p.made ? p.passerId : null, passerId: p.passerId ?? "none", catchAndShoot: close && p.passerId ? p.catchAndShoot : null,
    blockerId: p.blockerId, outOfBounds: p.out, rebounderId: p.rebounderId, reboundContesterIds: p.contesterIds, reboundNoContest: !!p.rebounderId && !p.contesterIds.length,
  })
}
