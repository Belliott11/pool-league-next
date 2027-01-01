import { AREAS, bookOf, gameplan, LONG_SECS, per, pps, took, type PlayRef } from "@/lib/gameplan"
import { filmedGames } from "@/lib/filmed"
import { defendersOf } from "@/lib/matchupRecord"
import { forPlayer } from "@/lib/pronouns"
import type { Game, PooleanState } from "@/lib/types"

// Did the plan work? (asked 2027-01-01): after a filmed night, what the Gameplan said about each opponent going in, from earlier nights only,
// against what that opponent did in the games you played against them. A shot to take away worked when they got there less often than usual, a
// shot to live with worked when it was worth less than their usual shot, and so on. Close to usual is neither. One night is a small sample,
// so an opponent needs MIN_TONIGHT shots, and the card says so.

export interface PlanCheck { them: string; key: string; say: string; text: string; worked: boolean | null; plays: PlayRef[] }

export const MIN_TONIGHT = 4
const MIN_MINE = 3 // your own shots against them
const NEAR = 0.05 // shares this close are the same
const NEAR_PPS = 0.1
const SHOW = 3

const pct = (x: number) => `${Math.round(100 * x)}%`
const than = (gap: number, near: number) => (Math.abs(gap) < near ? null : gap > 0)

const going = new WeakMap<PooleanState, Map<string, PooleanState>>()
/** The league data as it was going into a night, kept so the book is worked out once. */
function goingIn(state: PooleanState, date: string): PooleanState {
  const m = going.get(state) ?? going.set(state, new Map()).get(state)!
  return m.get(date) ?? m.set(date, { ...state, games: state.games.filter((g) => (g.date || "") < date) }).get(date)!
}

/** `only`: the opponents whose plan was opened (planLooks.ts); everyone when left out. */
export function planCheck(state: PooleanState, pid: string, date: string, only?: Set<string>): PlanCheck[] {
  const games = (filmedGames(state) as Game[]).filter((g) => g.date === date && (g.teamA.includes(pid) || g.teamB.includes(pid)))
  const other = (g: Game) => (g.teamA.includes(pid) ? g.teamB : g.teamA)
  const then = goingIn(state, date), past = bookOf(then)
  const out: (PlanCheck & { size: number })[] = []
  for (const them of [...new Set(games.flatMap(other))]) {
    if (only && !only.has(them)) continue
    const plan = gameplan(then, them), was = past.people.get(them)
    if (!plan || !was) continue
    const met = games.filter((g) => other(g).includes(them))
    const p = bookOf({ ...state, games: met }).people.get(them)
    if (!p) continue
    const shots = p.all.all.shots
    const push = (key: string, say: string, text: string, worked: boolean | null, plays: PlayRef[], size: number) =>
      out.push({ them, key, say, text: forPlayer(them, text), worked, plays, size })
    for (const t of shots >= MIN_TONIGHT ? plan.stop : []) {
      if (t.area && (t.key === "take" || t.key === "leave")) {
        const a = p.area[t.area], usual = was.area[t.area], where = AREAS[t.area].where
        const now = a.all.shots / shots, used = usual.shots / was.all.shots
        if (t.key === "take")
          push(t.key, t.say, a.all.shots ? `${took(a.all)} ${where}, ${pct(now)} of their shots. It was ${pct(used)} before.` : `No shots ${where}. It was ${pct(used)} of their shots before.`, than(used - now, NEAR), a.plays, shots)
        else if (a.all.shots >= 2)
          push(t.key, t.say, `${took(a.all)} ${where}, ${per(pps(a.all))} points a shot. Their usual shot was worth ${per(pps(was.all))}.`, than(pps(was.all) - pps(a.all), NEAR_PPS), a.plays, a.all.shots)
      }
      if (t.key === "contest") {
        const n = p.guarded.all.shots + p.open.all.shots, used = was.guarded.shots / (was.guarded.shots + was.open.shots)
        if (n >= MIN_TONIGHT) push(t.key, t.say, `${Math.round(p.guarded.all.shots)} of ${Math.round(n)} shots guarded, ${pct(p.guarded.all.shots / n)}. It was ${pct(used)} before.`, than(p.guarded.all.shots / n - used, NEAR), p.open.plays, n)
      }
      if (t.key === "clock") {
        const n = p.late.all.shots + p.early.all.shots, used = was.late.shots / (was.late.shots + was.early.shots)
        if (n >= MIN_TONIGHT) push(t.key, t.say, `${Math.round(p.late.all.shots)} of ${Math.round(n)} shots came after ${LONG_SECS} seconds, ${pct(p.late.all.shots / n)}. It was ${pct(used)} before.`, than(p.late.all.shots / n - used, NEAR), p.late.plays.length ? p.late.plays : p.early.plays, n)
      }
      if (t.key === "press") {
        const each = was.tov.w / was.worth
        push(t.key, t.say, `${p.tov.n} ${p.tov.n === 1 ? "turnover" : "turnovers"} in ${met.length} ${met.length === 1 ? "game" : "games"}. It was ${each.toFixed(1)} a game before.`, than(p.tov.n / met.length - each, 0.3), p.tov.all, shots)
      }
    }
    if (plan.score.some((t) => t.key === "attack")) {
      const mine = met.flatMap((g) => g.scoringEvents.filter((e) => e.scorerId === pid && e.points > 1 && defendersOf(g, e).includes(them)).map((e) => ({ g, e })))
      const points = mine.reduce((s, { e }) => s + (e.made === false ? 0 : e.points), 0), usual = pps(past.league.allowed)
      if (mine.length >= MIN_MINE)
        push("attack", plan.score.find((t) => t.key === "attack")!.say, `${points} ${points === 1 ? "point" : "points"} on ${mine.length} shots against them, ${per(points / mine.length)} a shot. The usual guarded shot was worth ${per(usual)}.`, than(points / mine.length - usual, NEAR_PPS), mine.map(({ g, e }) => ({ game: g.id, event: e.id })), mine.length + 4)
    }
  }
  // One line an opponent before a second about anyone, the most shots first.
  const seen = new Map<string, number>()
  return out
    .sort((x, y) => y.size - x.size)
    .map((c) => { const nth = seen.get(c.them) ?? 0; seen.set(c.them, nth + 1); return { c, nth } })
    .sort((x, y) => x.nth - y.nth)
    .slice(0, SHOW)
    .map(({ c: { size: _, ...c } }) => c)
}
