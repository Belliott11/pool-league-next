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

export interface Tip { key: string; say: string; why: string; score: number }
export interface Plan { id: string; stop: Tip[]; score: Tip[]; between: string[]; shots: number }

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

type Area = "close" | "mid" | "three" | "catch" | "drive" | "move"
const AREAS: Record<Area, { where: string; take: string; leave: string; look: string; cut: string }> = {
  close: { where: "close in", take: "Keep them away from the basket", leave: "Make them finish over you", look: "Shots close in", cut: "Shots close in" },
  mid: { where: "on longer 2s", take: "Take away the longer 2", leave: "Live with the longer 2", look: "Longer 2s", cut: "Longer 2s" },
  three: { where: "from 3", take: "Close out on the 3", leave: "Live with the 3", look: "3s", cut: "3s" },
  catch: { where: "off the catch", take: "Stay attached off the ball", leave: "Back off on the catch", look: "Shots off the catch", cut: "Shots off the catch" },
  drive: { where: "driving", take: "Stop the drive", leave: "Make them drive", look: "Drives", cut: "Drives" },
  move: { where: "off their own move", take: "Do not let them set up their own shot", leave: "Make them create their own shot", look: "Your own move", cut: "Your own move" },
}

interface Tally { shots: number; made: number; points: number }
const zero = (): Tally => ({ shots: 0, made: 0, points: 0 })
const add = (t: Tally, e: ScoringEvent, w = 1) => {
  t.shots += w
  if (e.made !== false) { t.made += w; t.points += w * e.points }
}
const pps = (t: Tally) => (t.shots ? t.points / t.shots : 0)
const leaned = (t: Tally, to: number, by: number) => (t.points + by * to) / (t.shots + by) - to

interface Person {
  games: number
  all: Tally
  area: Record<Area, Tally>
  open: Tally
  guarded: Tally
  early: Tally // within LONG_SECS of getting the ball
  late: Tally
  tov: { n: number; pass: number; handle: number }
  allowed: Tally // shots they guarded
  beaten: number
  forced: number // turnovers they forced
}
interface Book { people: Map<string, Person>; league: Person; pairs: Map<string, Tally>; out: { two: [number, number]; three: [number, number] } }

const person = (): Person => ({
  games: 0, all: zero(), area: { close: zero(), mid: zero(), three: zero(), catch: zero(), drive: zero(), move: zero() },
  open: zero(), guarded: zero(), early: zero(), late: zero(), tov: { n: 0, pass: 0, handle: 0 }, allowed: zero(), beaten: 0, forced: 0,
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
function bookOf(state: PooleanState): Book {
  const have = books.get(state)
  if (have) return have
  const b: Book = { people: new Map(), league: person(), pairs: new Map(), out: { two: [0, 0], three: [0, 0] } }
  const of = (id: string) => b.people.get(id) ?? b.people.set(id, person()).get(id)!
  const both = (id: string, f: (p: Person) => void) => { f(of(id)); f(b.league) }
  for (const g of filmedGames(state) as Game[]) {
    for (const id of [...g.teamA, ...g.teamB]) both(id, (p) => { p.games++ })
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
        if (e.contestLevel === "beat") { p.beaten += 1 / ds.length; b.league.beaten += 1 / ds.length }
        const key = `${d}|${e.scorerId}`
        add(b.pairs.get(key) ?? b.pairs.set(key, zero()).get(key)!, e, 1 / ds.length)
      }
    }
    if (timed(g)) for (const s of gameTrips(g).shots) both(s.e.scorerId, (p) => add(s.secs >= LONG_SECS ? p.late : p.early, s.e))
    for (const t of g.turnoverEvents) {
      if (t.missEventId) continue
      const kind = t.turnoverType as string | undefined
      both(t.playerId, (p) => {
        p.tov.n++
        if (kind === "badPass") p.tov.pass++
        if (kind === "lostHandle" || kind === "stripped") p.tov.handle++
      })
      if (t.opponentId) both(t.opponentId, (p) => { p.forced++ })
    }
  }
  books.set(state, b)
  return b
}

const n0 = (x: number) => String(Math.round(x))
const took = (t: Tally) => `${n0(t.made)} of ${n0(t.shots)}`
const per = (x: number) => x.toFixed(2)

/** Their best and worst kind of shot against the league's average shot, where there is enough of it and the gap is real. */
function bestAndWorst(p: Person, league: Person): { best: { a: Area; by: number } | null; worst: { a: Area; by: number } | null } {
  const avg = pps(league.all)
  const rows = (Object.keys(AREAS) as Area[]).filter((a) => p.area[a].shots >= MIN_KIND).map((a) => ({ a, by: leaned(p.area[a], avg, LEAN) })).sort((x, y) => y.by - x.by)
  const best = rows[0] && rows[0].by >= 0.1 ? rows[0] : null
  const last = rows[rows.length - 1]
  return { best, worst: last && last.by <= -0.1 ? last : null }
}

const possessive = (text: string, mine: boolean) => (mine ? text.replace("their own", "your own") : text)
const line = (p: Person, a: Area, mine = false) => `${took(p.area[a])} ${possessive(AREAS[a].where, mine)}, ${per(pps(p.area[a]))} points a shot`

function stopTips(p: Person, league: Person): Tip[] {
  const out: Tip[] = []
  const { best, worst } = bestAndWorst(p, league)
  if (best) out.push({ key: "take", say: AREAS[best.a].take, why: `${line(p, best.a)}.`, score: 1 + best.by })
  if (worst) out.push({ key: "leave", say: AREAS[worst.a].leave, why: `${line(p, worst.a)}.`, score: 0.9 - worst.by })
  if (p.open.shots >= MIN_SIDE && p.guarded.shots >= MIN_SIDE) {
    const gap = pps(league.open) + leaned(p.open, pps(league.open), LEAN) - pps(league.guarded) - leaned(p.guarded, pps(league.guarded), LEAN)
    if (gap >= 0.25) out.push({ key: "contest", say: "Get a hand up every time", why: `${per(pps(p.open))} points a shot open, ${per(pps(p.guarded))} guarded.`, score: gap })
  }
  const rate = (x: Person) => x.tov.n / Math.max(1, x.tov.n + x.all.shots)
  const over = rate(p) / (rate(league) || 1)
  if (p.tov.n >= MIN_TOV && over >= 1.2) {
    const pass = p.tov.pass > p.tov.handle
    const kind = pass ? `${p.tov.pass} on bad passes` : p.tov.handle ? `${p.tov.handle} lost or stripped` : ""
    out.push({
      key: "press", say: pass ? "Play the passing lanes" : "Press the ball", score: 0.4 * over,
      why: `${n0(p.tov.n)} turnovers in ${p.games} ${p.games === 1 ? "game" : "games"}${kind ? `, ${kind}` : ""}.`,
    })
  }
  if (p.late.shots >= MIN_SIDE && p.early.shots >= MIN_SIDE) {
    const gap = leaned(p.early, pps(league.early), LEAN) + pps(league.early) - leaned(p.late, pps(league.late), LEAN) - pps(league.late)
    if (gap >= 0.3) out.push({ key: "clock", say: "Make them use the clock", why: `${per(pps(p.late))} points a shot after ${LONG_SECS} seconds with the ball, ${per(pps(p.early))} before.`, score: gap })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, SHOW_STOP)
}

function scoreTips(p: Person, league: Person): Tip[] {
  const out: Tip[] = []
  if (p.allowed.shots >= MIN_GUARD) {
    const by = leaned(p.allowed, pps(league.allowed), GUARD_LEAN)
    const why = `Shooters have ${n0(p.allowed.points)} points on ${n0(p.allowed.shots)} shots against them.`
    if (by >= 0.1) out.push({ key: "attack", say: "Go at them", why, score: 1 + by })
    if (by <= -0.1) out.push({ key: "avoid", say: "Move the ball, do not force it", why, score: 1 - by })
    if (p.beaten / p.allowed.shots >= 0.25) out.push({ key: "drive", say: "Drive at them", why: `Beaten on ${n0(p.beaten)} of ${n0(p.allowed.shots)} shots they guarded.`, score: 0.8 + p.beaten / p.allowed.shots })
  }
  const each = p.forced / Math.max(1, p.games), usual = league.forced / Math.max(1, league.games)
  if (p.forced >= 4 && each >= 1.3 * usual) out.push({ key: "care", say: "Look after the ball", why: `Forces ${each.toFixed(1)} turnovers a game, the usual is ${usual.toFixed(1)}.`, score: each / usual / 2 })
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
    const pts = (t: Tally) => `${n0(t.points)} ${Math.round(t.points) === 1 ? "point" : "points"} on ${n0(t.shots)} shots`
    if (mine && mine.shots >= 4) between.push(forPlayer(them, `You have held them to ${pts(mine)}.`))
    if (theirs && theirs.shots >= 4) between.push(forPlayer(them, `You have ${pts(theirs)} against them.`))
    const [w, l] = pairRecord(me, them, state).vs
    if (w + l >= 3) between.push(w === l ? `You are ${w}-${l} against each other.` : `You are ${w}-${l} when you meet.`)
  }
  const stop = said(them, stopTips(p, b.league)), score = said(them, scoreTips(p, b.league))
  return stop.length || score.length ? { id: them, stop, score, between, shots: p.all.shots } : null
}

/** Your own shots: the kind to look for and the kind to cut. */
export function yourShots(state: PooleanState, me: string): Tip[] {
  const b = bookOf(state), p = b.people.get(me)
  if (!p) return []
  const { best, worst } = bestAndWorst(p, b.league)
  return [
    ...(best ? [{ key: "look", say: `Look for: ${AREAS[best.a].look.toLowerCase()}`, why: `${line(p, best.a, true)}.`, score: best.by }] : []),
    ...(worst ? [{ key: "cut", say: `Take fewer: ${AREAS[worst.a].cut.toLowerCase()}`, why: `${line(p, worst.a, true)}.`, score: -worst.by }] : []),
  ]
}

/** What holds against anyone, each only while the league's numbers say so. */
export function basics(state: PooleanState): Tip[] {
  const { league: l, out } = bookOf(state), tips: Tip[] = []
  const c = l.area.close, far = l.area.three
  if (c.shots >= 20 && far.shots >= 20 && pps(c) > pps(far) + 0.1) tips.push({ key: "rim", say: "Get to the basket and keep them from it", why: `${per(pps(c))} points a shot close in, ${per(pps(far))} from 3.`, score: 4 })
  if (l.late.shots >= 20 && l.early.shots >= 20 && pps(l.early) > pps(l.late) + 0.1) tips.push({ key: "clock", say: `Shoot within ${LONG_SECS} seconds, defend past them`, why: `${per(pps(l.early))} points a shot before ${LONG_SECS} seconds, ${per(pps(l.late))} after.`, score: 3 })
  if (l.open.shots >= 20 && l.guarded.shots >= 20 && pps(l.open) > pps(l.guarded) + 0.05) tips.push({ key: "hand", say: "Get a hand up", why: `${per(pps(l.open))} points a shot open, ${per(pps(l.guarded))} guarded.`, score: 2 })
  const [o2, m2] = out.two, [o3, m3] = out.three
  if (m2 >= 20 && m3 >= 20 && o3 / m3 > o2 / m2 + 0.05) tips.push({ key: "out", say: "A missed 3 goes out more often", why: `${Math.round((100 * o3) / m3)}% of missed 3s go out of bounds, ${Math.round((100 * o2) / m2)}% of missed 2s.`, score: 1 })
  return tips
}

/** The other team, the one Who should guard whom gives you first, then whoever shoots most. */
export function opponentsTonight(state: PooleanState, game: Pick<Game, "teamA" | "teamB">, me: string): { ids: string[]; yours: string | null } {
  const a = game.teamA.includes(me)
  if (!a && !game.teamB.includes(me)) return { ids: [], yours: null }
  const plan = guardPlan(state, game), yours = (a ? plan.forA : plan.forB).find((c) => c.defenderId === me)?.scorerId ?? null
  const b = bookOf(state), vol = (id: string) => { const p = b.people.get(id); return p ? p.all.shots / p.games : 0 }
  return { ids: [...(a ? game.teamB : game.teamA)].sort((x, y) => Number(y === yours) - Number(x === yours) || vol(y) - vol(x)), yours }
}

/** Everyone there is a plan for, most filmed first, for the picker on your own page. */
export const planned = (state: PooleanState, me: string) =>
  state.players.filter((p) => p.id !== me).map((p) => gameplan(state, p.id, me)).filter((p): p is Plan => p !== null).sort((a, b) => b.shots - a.shots || a.id.localeCompare(b.id))

