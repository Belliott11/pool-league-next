import { playValues, type PlayValue } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { guardPlan } from "@/lib/guardPlan"
import { GUARDED_LEVELS, OPEN_LEVELS } from "@/lib/guardedShooting"
import { pairRecord } from "@/lib/headToHead"
import { shotZone } from "@/lib/insight"
import { defendersOf } from "@/lib/matchupRecord"
import { forPlayer } from "@/lib/pronouns"
import { kindOf } from "@/lib/shotMix"
import { gameTrips, timed } from "@/lib/tripPace"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Gameplan (asked 2027-01-01): how to play one person, as things to do with the number behind each. Stopping them: the shot to take away, the
// shot to live with, whether a hand up matters, whether to press the ball, whether to make them use the clock. Scoring on them: go at them or
// move the ball, drive, look after it. Then what has happened between the two of you, your own best and worst shot, and what holds against
// anyone. Everything is worked out from every filmed game whatever the Filters (advice needs all the film there is, like Film before you
// play), each number leaned on the league's so a few lucky shots are not a plan, and nothing is said under the minimums below.

//
// Newer summers count more (asked 2027-01-01): every game from a summer before the latest filmed one counts OLD as much, so somebody who
// has changed is not read by their old shots for long. Inside one summer every game counts the same. Where both summers have enough, a
// line gives them side by side, and `changed` says so when the gap is more than luck.

export interface PlayRef { game: string; event: string }
export interface Tip { key: string; say: string; why: string; score: number; plays: PlayRef[]; of?: string; area?: Area }
export interface Plan { id: string; stop: Tip[]; score: Tip[]; between: string[]; changed: string | null; shots: number }

export const THIN = 25 // fewer filmed shots than this is an early read (italics)
export const MIN_KIND = 5 // shots of a kind
export const LEAN = 6
export const MIN_GUARD = 8 // shots guarded
const GUARD_LEAN = 8
export const MIN_SIDE = 8 // shots each side of a split (open and guarded, early and late on the clock)
const MIN_TOV = 5
const SHOW_STOP = 3
const SHOW_SCORE = 2
export const LONG_SECS = 15
export const OLD = 0.5 // what a game from an earlier summer counts
const CHANGE_Z = 1.64 // how far past luck a change between summers has to be

export type Area = "close" | "mid" | "three" | "catch" | "drive" | "move"
export const AREAS: Record<Area, { where: string; take: string; leave: string; look: string; cut: string }> = {
  close: { where: "close in", take: "Keep them away from the basket", leave: "Make them finish over you", look: "Shots close in", cut: "Shots close in" },
  mid: { where: "on longer 2s", take: "Take away the longer 2", leave: "Live with the longer 2", look: "Longer 2s", cut: "Longer 2s" },
  three: { where: "from 3", take: "Close out on the 3", leave: "Live with the 3", look: "3s", cut: "3s" },
  catch: { where: "off the catch", take: "Stay attached off the ball", leave: "Back off on the catch", look: "Shots off the catch", cut: "Shots off the catch" },
  drive: { where: "driving", take: "Stop the drive", leave: "Make them drive", look: "Drives", cut: "Drives" },
  move: { where: "off their own move", take: "Do not let them set up their own shot", leave: "Make them create their own shot", look: "Your own move", cut: "Your own move" },
}

// `shots`, `made` and `points` are weighted by summer, for working out; `all` and `now` are plain counts, for saying.
interface Count { shots: number; made: number; points: number }
interface Tally extends Count { all: Count; now: Count; plays: PlayRef[] }
const count = (): Count => ({ shots: 0, made: 0, points: 0 })
const zero = (): Tally => ({ ...count(), all: count(), now: count(), plays: [] })
const plus = (t: Count, e: ScoringEvent, w: number) => {
  t.shots += w
  if (e.made !== false) { t.made += w; t.points += w * e.points }
}
export const pps = (t: Count) => (t.shots ? t.points / t.shots : 0)
const leaned = (t: Tally, to: number, by: number) => (t.points + by * to) / (t.shots + by) - to
const before = (t: Tally): Count => ({ shots: t.all.shots - t.now.shots, made: t.all.made - t.now.made, points: t.all.points - t.now.points })

export interface Person {
  games: number
  all: Tally
  area: Record<Area, Tally>
  open: Tally
  guarded: Tally
  early: Tally // within LONG_SECS of getting the ball
  late: Tally
  tov: { n: number; w: number; pass: PlayRef[]; handle: PlayRef[]; all: PlayRef[] }
  worth: number // games, weighted by summer
  allowed: Tally // shots they guarded
  beaten: { w: number; n: number; plays: PlayRef[] }
  forced: { w: number; n: number; plays: PlayRef[] } // turnovers they forced
}
export interface Book { summers: number[]; people: Map<string, Person>; league: Person; pairs: Map<string, Tally>; out: { two: [number, number]; three: [number, number] } }

const person = (): Person => ({
  games: 0, all: zero(), area: { close: zero(), mid: zero(), three: zero(), catch: zero(), drive: zero(), move: zero() },
  open: zero(), guarded: zero(), early: zero(), late: zero(), tov: { n: 0, w: 0, pass: [], handle: [], all: [] }, worth: 0, allowed: zero(),
  beaten: { w: 0, n: 0, plays: [] }, forced: { w: 0, n: 0, plays: [] },
})
const isShot = (e: ScoringEvent) => e.points === 2 || e.points === 3

function areasOf(e: ScoringEvent): Area[] {
  const z = shotZone(e), k = kindOf(e), out: Area[] = []
  if (e.points === 3) out.push("three")
  else if (z === "close" || e.dunk) out.push("close")
  else if (z === "mid") out.push("mid")
  if (k === "catch" || k === "drive" || k === "move") out.push(k)
  return out
}

const books = new WeakMap<PooleanState, Book>()
export function bookOf(state: PooleanState): Book {
  const have = books.get(state)
  if (have) return have
  const games = filmedGames(state) as Game[], yearOf = (g: Game) => Number((g.date || "").slice(0, 4))
  const summers = [...new Set(games.map(yearOf))].sort((x, y) => y - x)
  const b: Book = { summers, people: new Map(), league: person(), pairs: new Map(), out: { two: [0, 0], three: [0, 0] } }
  const of = (id: string) => b.people.get(id) ?? b.people.set(id, person()).get(id)!
  const both = (id: string, f: (p: Person) => void) => { f(of(id)); f(b.league) }
  // Newest game first, so the plays behind a line start with the latest.
  for (const g of [...games].sort((x, y) => (y.date || "").localeCompare(x.date || ""))) {
    const latest = yearOf(g) === summers[0], w = latest ? 1 : OLD
    const add = (t: Tally, e: ScoringEvent, share = 1) => {
      plus(t, e, w * share)
      plus(t.all, e, share)
      if (latest) plus(t.now, e, share)
      t.plays.push({ game: g.id, event: e.id })
    }
    for (const id of [...g.teamA, ...g.teamB]) both(id, (p) => { p.games++; p.worth += w })
    const outs = new Set(g.turnoverEvents.map((t) => t.missEventId).filter(Boolean))
    for (const e of g.scoringEvents) {
      if (!isShot(e)) continue
      both(e.scorerId, (p) => {
        add(p.all, e)
        for (const a of areasOf(e)) add(p.area[a], e)
        if (OPEN_LEVELS.includes(e.contestLevel ?? "")) add(p.open, e)
        if (GUARDED_LEVELS.includes(e.contestLevel ?? "")) add(p.guarded, e)
      })
      if (e.made === false) {
        const o = b.out[e.points === 3 ? "three" : "two"]
        o[1]++
        if (outs.has(e.id)) o[0]++
      }
      const ds = defendersOf(g, e)
      if (ds.length) add(b.league.allowed, e)
      for (const d of ds) {
        const p = of(d)
        add(p.allowed, e, 1 / ds.length)
        if (e.contestLevel === "beat") { p.beaten.w += w / ds.length; p.beaten.n += 1 / ds.length; p.beaten.plays.push({ game: g.id, event: e.id }) }
        const key = `${d}|${e.scorerId}`
        add(b.pairs.get(key) ?? b.pairs.set(key, zero()).get(key)!, e, 1 / ds.length)
      }
    }
    if (timed(g)) for (const s of gameTrips(g).shots) both(s.e.scorerId, (p) => add(s.secs >= LONG_SECS ? p.late : p.early, s.e))
    for (const t of g.turnoverEvents) {
      if (t.missEventId) continue
      const kind = t.turnoverType as string | undefined, ref = { game: g.id, event: t.id }
      both(t.playerId, (p) => {
        p.tov.n++
        p.tov.w += w
        p.tov.all.push(ref)
        if (kind === "badPass") p.tov.pass.push(ref)
        if (kind === "lostHandle" || kind === "stripped") p.tov.handle.push(ref)
      })
      if (t.opponentId) both(t.opponentId, (p) => { p.forced.n++; p.forced.w += w; p.forced.plays.push(ref) })
    }
  }
  books.set(state, b)
  return b
}

const n0 = (x: number) => String(Math.round(x))
export const took = (t: Count) => `${n0(t.made)} of ${n0(t.shots)}`
export const per = (x: number) => x.toFixed(2)

/** Their best and worst kind of shot against the league's average shot, where there is enough of it and the gap is real. */
function bestAndWorst(p: Person, league: Person): { best: { a: Area; by: number } | null; worst: { a: Area; by: number } | null } {
  const avg = pps(league.all)
  const rows = (Object.keys(AREAS) as Area[]).filter((a) => p.area[a].all.shots >= MIN_KIND).map((a) => ({ a, by: leaned(p.area[a], avg, LEAN) })).sort((x, y) => y.by - x.by)
  const best = rows[0] && rows[0].by >= 0.1 ? rows[0] : null
  const last = rows[rows.length - 1]
  return { best, worst: last && last.by <= -0.1 ? last : null }
}

const possessive = (text: string, mine: boolean) => (mine ? text.replace("their own", "your own") : text)
/** "last summer" when the only earlier film is from the year before, else "before that". */
const earlier = (b: Book) => (b.summers.length === 2 && b.summers[1] === b.summers[0] - 1 ? "last summer" : "before that")
const split = (t: Tally) => t.now.shots >= MIN_KIND && before(t).shots >= MIN_KIND
// Latest summer always reads "this summer" only when there is an earlier one to set it against.
const bySummer = (b: Book, t: Tally) => `${took(t.now)} this summer, ${took(before(t))} ${earlier(b)}`
const line = (b: Book, p: Person, a: Area, mine = false) => {
  const t = p.area[a], where = possessive(AREAS[a].where, mine)
  return split(t) ? `${where[0].toUpperCase()}${where.slice(1)}: ${bySummer(b, t)}` : `${took(t.all)} ${where}, ${per(pps(t.all))} points a shot`
}

/** The kind of shot that has changed most since the summers before, when it is past luck. */
function changed(b: Book, p: Person): string | null {
  const rows = (Object.keys(AREAS) as Area[]).flatMap((a) => {
    const t = p.area[a], x = t.now, y = before(t)
    if (x.shots < MIN_SIDE || y.shots < MIN_SIDE) return []
    const pool = t.all.made / t.all.shots, se = Math.sqrt(pool * (1 - pool) * (1 / x.shots + 1 / y.shots))
    const z = se ? (x.made / x.shots - y.made / y.shots) / se : 0
    return Math.abs(z) >= CHANGE_Z ? [{ a, t, z }] : []
  }).sort((x, y) => Math.abs(y.z) - Math.abs(x.z))
  const top = rows[0]
  return top ? `${top.z > 0 ? "Better" : "Colder"} ${AREAS[top.a].where} than ${earlier(b) === "last summer" ? "last summer" : "before"}: ${bySummer(b, top.t)}.` : null
}

function stopTips(b: Book, p: Person): Tip[] {
  const out: Tip[] = [], league = b.league
  const { best, worst } = bestAndWorst(p, league)
  if (best) out.push({ key: "take", say: AREAS[best.a].take, why: `${line(b, p, best.a)}.`, score: 1 + best.by, plays: p.area[best.a].plays, area: best.a })
  if (worst) out.push({ key: "leave", say: AREAS[worst.a].leave, why: `${line(b, p, worst.a)}.`, score: 0.9 - worst.by, plays: p.area[worst.a].plays, area: worst.a })
  if (p.open.all.shots >= MIN_SIDE && p.guarded.all.shots >= MIN_SIDE) {
    const gap = pps(league.open) + leaned(p.open, pps(league.open), LEAN) - pps(league.guarded) - leaned(p.guarded, pps(league.guarded), LEAN)
    if (gap >= 0.25) out.push({ key: "contest", say: "Get a hand up every time", why: `${per(pps(p.open))} points a shot open, ${per(pps(p.guarded))} guarded.`, score: gap, plays: p.open.plays, of: "open shots" })
  }
  const rate = (x: Person) => x.tov.w / Math.max(1, x.tov.w + x.all.shots)
  const over = rate(p) / (rate(league) || 1)
  if (p.tov.n >= MIN_TOV && over >= 1.2) {
    const pass = p.tov.pass.length > p.tov.handle.length
    const kind = pass ? `${p.tov.pass.length} on bad passes` : p.tov.handle.length ? `${p.tov.handle.length} lost or stripped` : ""
    out.push({
      key: "press", say: pass ? "Play the passing lanes" : "Press the ball", score: 0.4 * over, plays: kind ? (pass ? p.tov.pass : p.tov.handle) : p.tov.all,
      why: `${n0(p.tov.n)} turnovers in ${p.games} ${p.games === 1 ? "game" : "games"}${kind ? `, ${kind}` : ""}.`,
    })
  }
  if (p.late.all.shots >= MIN_SIDE && p.early.all.shots >= MIN_SIDE) {
    const gap = leaned(p.early, pps(league.early), LEAN) + pps(league.early) - leaned(p.late, pps(league.late), LEAN) - pps(league.late)
    if (gap >= 0.3) out.push({ key: "clock", say: "Make them use the clock", why: `${per(pps(p.late))} points a shot after ${LONG_SECS} seconds with the ball, ${per(pps(p.early))} before.`, score: gap, plays: p.late.plays, of: "late shots" })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, SHOW_STOP)
}

function scoreTips(b: Book, p: Person): Tip[] {
  const out: Tip[] = [], league = b.league
  if (p.allowed.all.shots >= MIN_GUARD) {
    const by = leaned(p.allowed, pps(league.allowed), GUARD_LEAN)
    const t = p.allowed, on = (c: Count) => `${n0(c.points)} points on ${n0(c.shots)} shots`, plays = t.plays
    const why = split(t) ? `Shooters have ${on(t.now)} against them this summer, ${on(before(t))} ${earlier(b)}.` : `Shooters have ${on(t.all)} against them.`
    if (by >= 0.1) out.push({ key: "attack", say: "Go at them", why, score: 1 + by, plays })
    if (by <= -0.1) out.push({ key: "avoid", say: "Move the ball, do not force it", why, score: 1 - by, plays })
    if (p.beaten.w / t.shots >= 0.25) out.push({ key: "drive", say: "Drive at them", why: `Beaten on ${n0(p.beaten.n)} of ${n0(t.all.shots)} shots they guarded.`, score: 0.8 + p.beaten.w / t.shots, plays: p.beaten.plays })
  }
  const each = p.forced.w / Math.max(OLD, p.worth), usual = league.forced.w / Math.max(OLD, league.worth)
  if (p.forced.n >= 4 && each >= 1.3 * usual) out.push({ key: "care", say: "Look after the ball", why: `Forces ${each.toFixed(1)} turnovers a game, the usual is ${usual.toFixed(1)}.`, score: each / usual / 2, plays: p.forced.plays })
  return out.sort((a, b) => b.score - a.score).slice(0, SHOW_SCORE)
}

const said = (id: string, tips: Tip[]): Tip[] => tips.map((t) => ({ ...t, say: forPlayer(id, t.say), why: forPlayer(id, t.why) }))

/** How to play one person. `me` adds what has happened between the two of you. Null when there is not enough film for a single line. */
export function gameplan(state: PooleanState, them: string, me?: string | null): Plan | null {
  const b = bookOf(state), p = b.people.get(them)
  if (!p) return null
  const between: string[] = []
  if (me && me !== them) {
    const mine = b.pairs.get(`${me}|${them}`), theirs = b.pairs.get(`${them}|${me}`)
    const pts = (t: Tally) => `${n0(t.all.points)} ${Math.round(t.all.points) === 1 ? "point" : "points"} on ${n0(t.all.shots)} shots`
    if (mine && mine.all.shots >= 4) between.push(forPlayer(them, `You have held them to ${pts(mine)}.`))
    if (theirs && theirs.all.shots >= 4) between.push(forPlayer(them, `You have ${pts(theirs)} against them.`))
    const [w, l] = pairRecord(me, them, state).vs
    if (w + l >= 3) between.push(w === l ? `You are ${w}-${l} against each other.` : `You are ${w}-${l} when you meet.`)
  }
  const stop = said(them, stopTips(b, p)), score = said(them, scoreTips(b, p))
  return stop.length || score.length ? { id: them, stop, score, between, changed: changed(b, p), shots: p.all.all.shots } : null
}

/** Your own shots: the kind to look for and the kind to cut. */
export function yourShots(state: PooleanState, me: string): Tip[] {
  const b = bookOf(state), p = b.people.get(me)
  if (!p) return []
  const { best, worst } = bestAndWorst(p, b.league)
  return [
    ...(best ? [{ key: "look", say: `Look for: ${AREAS[best.a].look.toLowerCase()}`, why: `${line(b, p, best.a, true)}.`, score: best.by, plays: p.area[best.a].plays }] : []),
    ...(worst ? [{ key: "cut", say: `Take fewer: ${AREAS[worst.a].cut.toLowerCase()}`, why: `${line(b, p, worst.a, true)}.`, score: -worst.by, plays: p.area[worst.a].plays }] : []),
  ]
}

/** What holds against anyone, each only while the league's numbers say so. */
export function basics(state: PooleanState): Tip[] {
  const { league: l, out } = bookOf(state), tips: Tip[] = []
  const c = l.area.close, far = l.area.three
  if (c.shots >= 20 && far.shots >= 20 && pps(c) > pps(far) + 0.1) tips.push({ key: "rim", say: "Get to the basket and keep them from it", why: `${per(pps(c))} points a shot close in, ${per(pps(far))} from 3.`, score: 4, plays: [] })
  if (l.late.shots >= 20 && l.early.shots >= 20 && pps(l.early) > pps(l.late) + 0.1) tips.push({ key: "clock", say: `Shoot within ${LONG_SECS} seconds, defend past them`, why: `${per(pps(l.early))} points a shot before ${LONG_SECS} seconds, ${per(pps(l.late))} after.`, score: 3, plays: [] })
  if (l.open.shots >= 20 && l.guarded.shots >= 20 && pps(l.open) > pps(l.guarded) + 0.05) tips.push({ key: "hand", say: "Get a hand up", why: `${per(pps(l.open))} points a shot open, ${per(pps(l.guarded))} guarded.`, score: 2, plays: [] })
  const [o2, m2] = out.two, [o3, m3] = out.three
  if (m2 >= 20 && m3 >= 20 && o3 / m3 > o2 / m2 + 0.05) tips.push({ key: "out", say: "A missed 3 goes out more often", why: `${Math.round((100 * o3) / m3)}% of missed 3s go out of bounds, ${Math.round((100 * o2) / m2)}% of missed 2s.`, score: 1, plays: [] })
  return tips
}

/** The other team, the one Who should guard whom gives you first, then whoever shoots most. */
export function opponentsTonight(state: PooleanState, game: Pick<Game, "teamA" | "teamB">, me: string): { ids: string[]; yours: string | null } {
  const a = game.teamA.includes(me)
  if (!a && !game.teamB.includes(me)) return { ids: [], yours: null }
  const plan = guardPlan(state, game), yours = (a ? plan.forA : plan.forB).find((c) => c.defenderId === me)?.scorerId ?? null
  const b = bookOf(state), vol = (id: string) => { const p = b.people.get(id); return p ? p.all.shots / Math.max(OLD, p.worth) : 0 }
  return { ids: [...(a ? game.teamB : game.teamA)].sort((x, y) => Number(y === yours) - Number(x === yours) || vol(y) - vol(x)), yours }
}

/** Everyone there is a plan for, most filmed first, for the picker on your own page. */
export const planned = (state: PooleanState, me: string) =>
  state.players.filter((p) => p.id !== me).map((p) => gameplan(state, p.id, me)).filter((p): p is Plan => p !== null).sort((a, b) => b.shots - a.shots || a.id.localeCompare(b.id))

/** The plays behind a line that can be watched, newest game first. */
export function tipPlays(state: PooleanState, refs: PlayRef[]): PlayValue[] {
  if (!refs.length) return []
  const all = new Map(playValues(state, [...new Set(refs.map((p) => p.game))]).map((p) => [`${p.gameId}|${p.id}`, p]))
  return refs.flatMap((r) => all.get(`${r.game}|${r.event}`) ?? []).filter((p) => p.t !== null)
}
export const watchLabel = (n: number, of = "plays") => `Watch ${n} ${n === 1 ? of.replace(/s$/, "") : of}`
/** What the plan check says beside each line. */
export const verdictOf = (worked: boolean | null) => (worked === null ? "About as usual" : worked ? "Worked" : "Did not work")
