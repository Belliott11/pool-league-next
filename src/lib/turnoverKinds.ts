import { playValues, type PlayValue } from "@/lib/epa"
import { filmedGames } from "@/lib/filmed"
import { filters, sizeAllowed } from "@/lib/filters"
import { countsForPlayer, outlierGames, perNormalGame } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

// How each player loses the ball (asked 2026-12-18, after turnovers became live-ball only): every live-ball turnover by its tagged kind,
// what each kind costs (how often it was a steal, and what the other team scored before the ball changed hands again), and each player's
// usual kind with the plays to watch. Misses ruled out of bounds are not turnovers here, as everywhere. The classic "Turnover Types" panel
// counts the same kinds; this adds the cost and the film. League rates follow the Filters menu's team sizes; a player's own numbers also
// leave out their outlier games, as the other newer cards do.

export const KINDS = [
  { key: "badPass", label: "Bad pass" },
  { key: "lostHandle", label: "Lost handle" },
  { key: "stripped", label: "Stripped" },
  { key: "driveError", label: "Lost on a drive" },
  { key: "decisionError", label: "Bad decision" },
  { key: "other", label: "Other" },
] as const
export type KindKey = (typeof KINDS)[number]["key"] | "untagged"
export const kindLabel = (k: KindKey) => KINDS.find((x) => x.key === k)?.label ?? "No kind tagged"
export const MIN_TOV = 4 // turnovers before a player's usual kind is named

export interface KindLine { kind: KindKey; n: number; share: number; stolen: number; known: number; pointsOff: number | null }
export interface TovRow { id: string; games: number; n: number; perGame: number; kinds: Partial<Record<KindKey, number>>; usual: KindKey[]; plays: PlayValue[]; rate: number } // rate: turnovers out of their shots, turnovers and free throws (at 0.44) together
export interface TurnoverKinds { total: number; league: KindLine[]; rows: TovRow[] }

const vt = (e: { videoTime?: number | null }) => (typeof e.videoTime === "number" ? e.videoTime : null)
const sideOf = (g: Game, pid: string) => (g.teamA.includes(pid) ? 0 : g.teamB.includes(pid) ? 1 : null)

// What the other team scored off a turnover: the next logged play after it by video time. Their shot counts its points (0 on a miss), their
// own turnover is 0, and anything else (the same team's play, no later play, no video time) is unknown.
export function pointsOff(g: Game, turnoverId: string): number | null {
  const ev = g.turnoverEvents.find((t) => t.id === turnoverId)
  const t = ev ? vt(ev) : null
  if (!ev || t === null) return null
  const mine = sideOf(g, ev.playerId)
  let next: { at: number; side: number | null; pts: number } | null = null
  for (const s of g.scoringEvents) {
    const at = vt(s)
    if (at !== null && at > t && (!next || at < next.at)) next = { at, side: sideOf(g, s.scorerId), pts: s.made === false ? 0 : s.points }
  }
  for (const o of g.turnoverEvents) {
    const at = vt(o)
    if (o.id !== ev.id && !o.missEventId && at !== null && at > t && (!next || at < next.at)) next = { at, side: sideOf(g, o.playerId), pts: 0 }
  }
  if (!next || mine === null || next.side === null || next.side === mine) return null
  return next.pts
}

const cache = new WeakMap<PooleanState, { key: string; out: TurnoverKinds }>()

export function turnoverKinds(state: PooleanState): TurnoverKinds {
  const key = JSON.stringify(filters())
  const hit = cache.get(state)
  if (hit && hit.key === key) return hit.out
  const games = filmedGames(state).filter(sizeAllowed)
  const byId = new Map(games.map((g) => [g.id, g]))
  const plays = playValues(state, games.map((g) => g.id)).filter((p) => p.kind === "turnover")
  type Acc = { n: number; stolen: number; known: number; off: number }
  const acc = new Map<KindKey, Acc>()
  const mine = new Map<string, PlayValue[]>()
  for (const p of plays) {
    const g = byId.get(p.gameId)!
    const ev = g.turnoverEvents.find((t) => t.id === p.id)
    const kind = (ev?.turnoverType as KindKey | undefined) ?? "untagged"
    const a = acc.get(kind) ?? { n: 0, stolen: 0, known: 0, off: 0 }
    a.n++
    if (ev?.stealEventId) a.stolen++
    const off = pointsOff(g, p.id)
    if (off !== null) { a.known++; a.off += off }
    acc.set(kind, a)
    const list = mine.get(p.player) ?? []
    list.push(p)
    mine.set(p.player, list)
  }
  const total = plays.length
  const order: KindKey[] = [...KINDS.map((k) => k.key), "untagged"]
  const league = order.filter((k) => acc.has(k)).map((k) => {
    const a = acc.get(k)!
    return { kind: k, n: a.n, share: a.n / total, stolen: a.stolen / a.n, known: a.known, pointsOff: a.known ? a.off / a.known : null }
  }).sort((x, y) => y.n - x.n)
  const rows: TovRow[] = []
  for (const [id, ps] of mine) {
    const skips = outlierGames(state, id)
    const own = ps.filter((p) => countsForPlayer(byId.get(p.gameId)!, skips))
    const theirs = games.filter((g) => countsForPlayer(g, skips) && sideOf(g, id) !== null)
    const played = theirs.length
    if (!played) continue
    const kinds: Partial<Record<KindKey, number>> = {}
    for (const p of own) {
      const k = (byId.get(p.gameId)!.turnoverEvents.find((t) => t.id === p.id)?.turnoverType as KindKey | undefined) ?? "untagged"
      kinds[k] = (kinds[k] ?? 0) + 1
    }
    // The kinds tied for the most (empty under MIN_TOV), in KINDS order.
    const tagged = KINDS.map((k) => k.key).filter((k) => kinds[k])
    const most = Math.max(0, ...tagged.map((k) => kinds[k]!))
    const usual = own.length >= MIN_TOV ? tagged.filter((k) => kinds[k] === most) : []
    // The share of what they finish that ends in a turnover, the number the classic Turnovers recomputed table held.
    let ended = own.length
    for (const g of theirs) for (const e of g.scoringEvents) if (e.scorerId === id) ended += e.points === 1 ? 0.44 : 1
    rows.push({ id, games: played, n: own.length, perGame: perNormalGame(own.length, theirs), kinds, usual, plays: own, rate: ended ? own.length / ended : 0 })
  }
  rows.sort((a, b) => b.n - a.n || b.perGame - a.perGame)
  const out = { total, league, rows }
  cache.set(state, { key, out })
  return out
}
