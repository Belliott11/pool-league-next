import { AREAS, bookOf, gameplan, LONG_SECS, per, pps, took, type Area, type Person, type PlayRef } from "@/lib/gameplan"
import { filmedGames } from "@/lib/filmed"
import { defendersOf } from "@/lib/matchupRecord"
import { askId, CALLS } from "@/lib/ownPlan"
import { forPlayer } from "@/lib/pronouns"
import type { Game, PooleanState } from "@/lib/types"

// Did the plan work? (asked 2027-01-01): after a filmed night, what the Gameplan said about each opponent going in, from earlier nights only,
// against what that opponent did in the games you played against them. A shot to take away worked when they got there less often than usual, a
// shot to live with worked when it was worth less than their usual shot, and so on. Close to usual is neither. One night is a small sample,
// so an opponent needs MIN_TONIGHT shots, and the card says so.

export interface PlanCheck { them: string; key: string; id: string; say: string; text: string; worked: boolean | null; plays: PlayRef[] }

export const MIN_TONIGHT = 4
const MIN_MINE = 3 // your own shots against them
const NEAR = 0.05 // shares this close are the same
const NEAR_PPS = 0.1
const SHOW = 3
const strip = ({ size: _, ...c }: PlanCheck & { size: number }): PlanCheck => c

const pct = (x: number) => `${Math.round(100 * x)}%`
const than = (gap: number, near: number) => (Math.abs(gap) < near ? null : gap > 0)

const going = new WeakMap<PooleanState, Map<string, PooleanState>>()
/** The league data as it was going into a night, kept so the book is worked out once. */
function goingIn(state: PooleanState, date: string): PooleanState {
  const m = going.get(state) ?? going.set(state, new Map()).get(state)!
  return m.get(date) ?? m.set(date, { ...state, games: state.games.filter((g) => (g.date || "") < date) }).get(date)!
}

interface Ask { key: string; say: string; area?: Area }
type Row = PlanCheck & { size: number }

/** One person's night against somebody: everything a line can be held against. Null when they did not meet on film. */
function meeting(state: PooleanState, pid: string, them: string, date: string) {
  const met = (filmedGames(state) as Game[]).filter((g) => g.date === date && ((g.teamA.includes(pid) && g.teamB.includes(them)) || (g.teamB.includes(pid) && g.teamA.includes(them))))
  const then = goingIn(state, date), past = bookOf(then), was = past.people.get(them)
  const p = met.length ? bookOf({ ...state, games: met }).people.get(them) : undefined
  return p && was ? { pid, them, met, then, past, was, p, shots: p.all.all.shots } : null
}
type Meeting = NonNullable<ReturnType<typeof meeting>>

/** One line against what happened; null when there is too little to hold it against. */
function judge({ pid, them, met, past, was, p, shots }: Meeting, t: Ask): Row | null {
  const row = (text: string, worked: boolean | null, plays: PlayRef[], size: number): Row => ({ them, key: t.key, id: askId(t), say: t.say, text: forPlayer(them, text), worked, plays, size })
  if (t.key === "attack") {
    const mine = met.flatMap((g) => g.scoringEvents.filter((e) => e.scorerId === pid && e.points > 1 && defendersOf(g, e).includes(them)).map((e) => ({ g, e })))
    const points = mine.reduce((s, { e }) => s + (e.made === false ? 0 : e.points), 0), usual = pps(past.league.allowed)
    if (mine.length < MIN_MINE) return null
    return row(`${points} ${points === 1 ? "point" : "points"} on ${mine.length} shots against them, ${per(points / mine.length)} a shot. The usual guarded shot was worth ${per(usual)}.`, than(points / mine.length - usual, NEAR_PPS), mine.map(({ g, e }) => ({ game: g.id, event: e.id })), mine.length + 4)
  }
  if (shots < MIN_TONIGHT) return null
  if (t.area && (t.key === "take" || t.key === "leave")) {
    const a = p.area[t.area], usual = was.area[t.area], where = AREAS[t.area].where
    const now = a.all.shots / shots, used = usual.shots / (was.all.shots || 1)
    if (t.key === "take")
      return row(a.all.shots ? `${took(a.all)} ${where}, ${pct(now)} of their shots. It was ${pct(used)} before.` : `No shots ${where}. It was ${pct(used)} of their shots before.`, than(used - now, NEAR), a.plays, shots)
    if (a.all.shots < 2) return null
    return row(`${took(a.all)} ${where}, ${per(pps(a.all))} points a shot. Their usual shot was worth ${per(pps(was.all))}.`, than(pps(was.all) - pps(a.all), NEAR_PPS), a.plays, a.all.shots)
  }
  const split = (x: Person, key: string) => (key === "contest" ? [x.guarded, x.open] : [x.late, x.early])
  if (t.key === "contest" || t.key === "clock") {
    const [yes, no] = split(p, t.key), [wasYes, wasNo] = split(was, t.key)
    const n = yes.all.shots + no.all.shots, before = wasYes.shots + wasNo.shots
    if (n < MIN_TONIGHT || !before) return null
    const now = yes.all.shots / n, used = wasYes.shots / before, of = `${Math.round(yes.all.shots)} of ${Math.round(n)} shots`
    const what = t.key === "contest" ? `${of} guarded` : `${of} came after ${LONG_SECS} seconds`
    return row(`${what}, ${pct(now)}. It was ${pct(used)} before.`, than(now - used, NEAR), t.key === "contest" ? no.plays : yes.plays.length ? yes.plays : no.plays, n)
  }
  if (t.key === "press") {
    const each = was.tov.w / was.worth
    return row(`${p.tov.n} ${p.tov.n === 1 ? "turnover" : "turnovers"} in ${met.length} ${met.length === 1 ? "game" : "games"}. It was ${each.toFixed(1)} a game before.`, than(p.tov.n / met.length - each, 0.3), p.tov.all, shots)
  }
  return null
}

const facing = (state: PooleanState, pid: string, date: string) =>
  [...new Set((filmedGames(state) as Game[]).filter((g) => g.date === date && (g.teamA.includes(pid) || g.teamB.includes(pid))).flatMap((g) => (g.teamA.includes(pid) ? g.teamB : g.teamA)))]

/** What the Gameplan said about somebody going in, each line held against the night. */
function said(m: Meeting): Row[] {
  const plan = gameplan(m.then, m.them)
  return plan ? [...plan.stop, ...plan.score.filter((t) => t.key === "attack")].map((t) => judge(m, t)).filter((r): r is Row => r !== null) : []
}

/** `only`: the opponents whose plan was opened (planLooks.ts); everyone when left out. `skip`: lines already shown as your own call. */
export function planCheck(state: PooleanState, pid: string, date: string, only?: Set<string>, skip?: Set<string>): PlanCheck[] {
  const out = facing(state, pid, date).filter((them) => !only || only.has(them)).flatMap((them) => {
    const m = meeting(state, pid, them, date)
    return m ? said(m).filter((r) => !skip?.has(`${them}|${r.id}`)) : []
  })
  // One line an opponent before a second about anyone, the most shots first.
  const seen = new Map<string, number>()
  return out
    .sort((x, y) => y.size - x.size)
    .map((c) => { const nth = seen.get(c.them) ?? 0; seen.set(c.them, nth + 1); return { c, nth } })
    .sort((x, y) => x.nth - y.nth)
    .slice(0, SHOW)
    .map(({ c }) => strip(c))
}

// Your own calls (ownPlan.ts, asked 2027-01-01): what you said would work before you saw the numbers, held against the night the same way.
export interface CallCheck { them: string; id: string; say: string; check: PlanCheck | null; agreed: boolean } // check null: too little to tell

export function callChecks(state: PooleanState, pid: string, date: string, calls: Map<string, string[]>): CallCheck[] {
  return facing(state, pid, date).flatMap((them) => {
    const mine = calls.get(them) ?? [], m = mine.length ? meeting(state, pid, them, date) : null
    if (!m) return []
    const plan = gameplan(m.then, them), app = new Set([...(plan?.stop ?? []), ...(plan?.score ?? [])].map(askId))
    return mine.flatMap((id) => {
      const c = CALLS.find((x) => x.id === id)
      if (!c) return []
      const say = forPlayer(them, c.say), r = judge(m, { ...c, say })
      return [{ them, id, say, agreed: app.has(id), check: r && strip(r) }]
    })
  })
}

/** Who reads players better: lines that worked out of the ones that worked or did not, yours and the app's on the same people and nights. */
export function callRecord(state: PooleanState, pid: string, nights: { date: string; calls: Map<string, string[]> }[]): { you: [number, number]; app: [number, number] } {
  const you: [number, number] = [0, 0], app: [number, number] = [0, 0]
  const count = (to: [number, number], worked: boolean | null | undefined) => { if (typeof worked === "boolean") { to[1]++; if (worked) to[0]++ } }
  for (const { date, calls } of nights) {
    for (const c of callChecks(state, pid, date, calls)) count(you, c.check?.worked)
    for (const [them, ids] of calls) {
      const m = ids.length ? meeting(state, pid, them, date) : null
      if (m) for (const r of said(m)) count(app, r.worked)
    }
  }
  return { you, app }
}
