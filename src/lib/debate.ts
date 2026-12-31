import { TIE_Z, tooClose } from "@/lib/closeCall"
import { pointsAdded } from "@/lib/epa"
import { headToHead, pairRecord } from "@/lib/headToHead"
import { winChancePlays } from "@/lib/wpaPlays"
import { playerLine, type PlayerLine } from "@/lib/nightRecap"
import { defenseTable, playerDefense } from "@/lib/playerDefense"
import { rankBoard, type StatKey } from "@/lib/rankBoard"
import { realSeasonsInOrder } from "@/lib/real"
import { computeLeaderboard } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"
import { signed } from "@/lib/format"

// "Settle it": two players side by side for an argument. Every row is a stat the site already works out, with a minimum sample before
// it counts, and the verdict is how many rows each one clearly wins: a row whose gap is within what chance would do on so few games is
// too close to call and counts for nobody (closeCall.ts, asked 2026-12-26).

export const MIN_GAMES = 3 // filmed games before a filmed stat counts
export const MIN_TRIPS = 10 // trips used before Points added counts
export const MIN_GUARDED = 5 // shots guarded before defense counts

const SHOT_SD = 1.1 // how much one 2 or 3 swings around its average, in points (0 most of the time, else 2 or 3)

export interface TapeRow {
  label: string
  a: number | null
  b: number | null
  text: (v: number) => string
  higher: boolean // true when a bigger number is better
  note: string // where it comes from
  close: boolean // both have a number, but the gap is too small to call
}

export interface Tape {
  rows: TapeRow[]
  aWins: number
  bWins: number
  close: number // rows too close to call
}

/** Who a row goes to: "a", "b", "close", or null when either has no number. */
export function rowWinner(r: TapeRow): "a" | "b" | "close" | null {
  if (r.a === null || r.b === null) return null
  if (r.close) return "close"
  return r.a > r.b === r.higher ? "a" : "b"
}

/** The verdict in a sentence, the same on the page and in the shared text. */
export function verdictWords(t: Tape, a: string, b: string): string {
  const rest = t.close ? ` ${t.close} too close to call.` : ""
  if (!t.aWins && !t.bWins) return t.close ? `Too close to call: no stat clearly favors either one yet.` : "Not enough games to compare yet."
  if (t.aWins === t.bWins) return `Dead even, ${t.aWins} to ${t.bWins}.${rest}`
  return `The stats favor ${t.aWins > t.bWins ? a : b}, ${Math.max(t.aWins, t.bWins)} to ${Math.min(t.aWins, t.bWins)}.${rest}`
}

// A player's record over every result on record (the old site's full list, filmed or not).
export function allTimeRecord(id: string): [number, number] {
  let w = 0
  let l = 0
  for (const s of realSeasonsInOrder())
    for (const g of s.games) {
      const onA = g.a.includes(id)
      const onB = g.b.includes(id)
      if (!onA && !onB) continue
      if ((onA && g.w === "A") || (onB && g.w === "B")) w++
      else l++
    }
  return [w, l]
}

const pct = (v: number) => `${Math.round(v * 100)}%`
const one = (v: number) => v.toFixed(1).replace("-", "−")

export function taleOfTheTape(state: PooleanState, a: string, b: string): Tape {
  const board = computeLeaderboard(state)
  const row = (id: string) => board.find((r) => r.player.id === id)
  const filmed = (id: string, f: (r: NonNullable<ReturnType<typeof row>>) => number | null) => {
    const r = row(id)
    return r && r.gp >= MIN_GAMES ? f(r) : null
  }
  const epa = pointsAdded(state).rows
  const pa = (id: string) => {
    const r = epa.find((x) => x.id === id)
    return r && r.used >= MIN_TRIPS ? r.perGame : null
  }
  // Win chance added over every play (wpaPlays.ts), per game: the same model as the Stats page.
  const wpa = winChancePlays(state).rows
  const wc = (id: string) => {
    const r = wpa.find((x) => x.id === id)
    return r && r.games >= MIN_GAMES ? r.perGame * 100 : null
  }
  const dt = defenseTable(state)
  const def = (id: string) => {
    const d = playerDefense(dt, id).me
    return d && d.shots >= MIN_GUARDED ? d.saved10 : null
  }
  const rec = (id: string) => {
    const [w, l] = allTimeRecord(id)
    return w + l >= MIN_GAMES ? w / (w + l) : null
  }
  const vs = pairRecord(a, b, state).vs
  const met = vs[0] + vs[1] > 0
  // How far each number is likely off, from the Leaderboard's own ranges over the same filmed games.
  const near = (stat: StatKey, x: number | null, y: number | null) => {
    if (x === null || y === null) return false
    const at = rankBoard(state, stat, "all")
    const se = (id: string) => at.find((r) => r.id === id)?.se ?? null
    return tooClose({ value: x, se: se(a) }, { value: y, se: se(b) })
  }
  // Two records: wins out of games, each game as uncertain as a coin with the two players' shared rate.
  const nearRecords = () => {
    const [[aw, al], [bw, bl]] = [allTimeRecord(a), allTimeRecord(b)]
    const p = (aw + bw) / Math.max(1, aw + al + bw + bl)
    const se = (n: number) => Math.sqrt((p * (1 - p)) / Math.max(1, n))
    return tooClose({ value: aw / Math.max(1, aw + al), se: se(aw + al) }, { value: bw / Math.max(1, bw + bl), se: se(bw + bl) })
  }
  // Defense is points saved per 10 shots guarded: a shot is worth 0, 2 or 3, about SHOT_SD points either way.
  const nearDefense = () => {
    const [x, y] = [playerDefense(dt, a).me, playerDefense(dt, b).me]
    const se = (n: number) => (10 * SHOT_SD) / Math.sqrt(n)
    return !!x && !!y && tooClose({ value: x.saved10, se: se(x.shots) }, { value: y.saved10, se: se(y.shots) })
  }
  const plain: Omit<TapeRow, "close">[] = [
    { label: "Against each other", a: met ? vs[0] : null, b: met ? vs[1] : null, text: (v) => String(v), higher: true, note: "Wins when on opposite teams, every result on record" },
    { label: "Win rate, all time", a: rec(a), b: rec(b), text: pct, higher: true, note: "Every result on record, filmed or not" },
    { label: "Two-Way a game", a: filmed(a, (r) => r.twoWayPer25), b: filmed(b, (r) => r.twoWayPer25), text: one, higher: true, note: "Offense plus defense, filmed games" },
    { label: "Points added a game", a: pa(a), b: pa(b), text: signed, higher: true, note: "Every play against an average trip" },
    { label: "Win chance added a game", a: wc(a), b: wc(b), text: signed, higher: true, note: "How far every play of theirs moved the win chance, filmed games" },
    { label: "Points a game", a: filmed(a, (r) => r.ptsPer25), b: filmed(b, (r) => r.ptsPer25), text: one, higher: true, note: "Filmed games, scaled to an average game" },
    { label: "Assists a game", a: filmed(a, (r) => r.astPer25), b: filmed(b, (r) => r.astPer25), text: one, higher: true, note: "Filmed games, scaled to an average game" },
    { label: "True shooting", a: filmed(a, (r) => (r.tsPct === null ? null : r.tsPct / 100)), b: filmed(b, (r) => (r.tsPct === null ? null : r.tsPct / 100)), text: pct, higher: true, note: "Points per shot, free throws included" },
    { label: "Defense", a: def(a), b: def(b), text: signed, higher: true, note: "Points saved per 10 shots guarded, against what those shooters usually score" },
    { label: "Live-ball turnovers a game", a: filmed(a, (r) => r.liveTovPer25), b: filmed(b, (r) => r.liveTovPer25), text: one, higher: false, note: "Fewer is better" },
  ]
  const by: Record<string, (r: Omit<TapeRow, "close">) => boolean> = {
    // Out of n meetings between two even players, the lead passes TIE_Z * sqrt(n) about half the time, each side a quarter.
    "Against each other": (r) => Math.abs(r.a! - r.b!) < TIE_Z * Math.sqrt(r.a! + r.b!),
    "Win rate, all time": nearRecords,
    "Two-Way a game": (r) => near("twoWay", r.a, r.b),
    "Points added a game": (r) => near("pointsAdded", r.a, r.b),
    "Win chance added a game": (r) => near("winChance", r.a, r.b),
    "Points a game": (r) => near("ppg", r.a, r.b),
    "Assists a game": (r) => near("apg", r.a, r.b),
    "True shooting": (r) => near("ts", r.a, r.b),
    Defense: nearDefense,
    "Live-ball turnovers a game": (r) => near("tovpg", r.a, r.b),
  }
  const rows: TapeRow[] = plain.map((r) => ({ ...r, close: r.a !== null && r.b !== null && (Math.abs(r.a - r.b) < 1e-6 || by[r.label](r)) }))
  const count = (w: ReturnType<typeof rowWinner>) => rows.filter((r) => rowWinner(r) === w).length
  return { rows, aWins: count("a"), bWins: count("b"), close: count("close") }
}

export interface BestGame {
  id: string
  game: Game
  line: PlayerLine
  won: boolean
}

// Each player's best games against the other (filmed meetings, by Two-Way; points when a game has no box score), up to two each.
export function bestAgainst(state: PooleanState, a: string, b: string, n = 2): BestGame[] {
  const h = headToHead(state, a, b)
  const pick = (id: string) =>
    h.meetings
      .map((m) => {
        const line = playerLine(m.game, id)
        const mine = id === a ? m.aScore : m.bScore
        const theirs = id === a ? m.bScore : m.aScore
        return { id, game: m.game, line, won: mine > theirs }
      })
      .filter((x) => x.line.pts > 0 || (x.line.twoWay ?? 0) > 0)
      .sort((x, y) => (y.line.twoWay ?? y.line.pts / 2) - (x.line.twoWay ?? x.line.pts / 2))
      .slice(0, n)
  return [...pick(a), ...pick(b)]
}
