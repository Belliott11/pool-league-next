// Games logged in the Poolean app, counted here too (asked 2026-12-28: "Games logged in Poolean count in the Stats tab"). Poolean keeps
// its games in its own database, and every stat reads this league's data, so a win logged there used to count for nothing until someone
// entered it here again. Both apps lay Poolean's finished games over the league data as they read it, each game once; nothing is written
// to either database. A game already in the league data (the same id, or the same teams on the same day) is that game, and the league's
// copy, with its film, is the one that counts.
//
// The ones laid over carry `fromPoolean`. The editor's first change to one (its video, its stats) makes it an ordinary game of the
// league (`settlePooled`); the rest are left out of everything that is saved. No imports beyond types: vite.config.ts uses this file too.
import type { Game, Player, PooleanState } from "./types.ts"

/** A row of Poolean's `games`, as its database, its public list (poolean.net/api/v1/games) and its app hand it over. */
export interface PooledRow {
  id: string
  date?: string // "Wed Jul 29"
  created?: string // "2026-07-29 23:42:54.275Z"
  order?: number
  teamA?: string[]
  teamB?: string[]
  winner?: string
  stats?: { id?: string; player?: string; team?: string; action?: string; at?: number }[] | null
  statsLive?: boolean
  target?: number
}

const POINTS: Record<string, number> = { fs_make: 1, fg2_make: 2, fg3_make: 3 }
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const DAY = 86_400_000

/** The day a game was played, YYYY-MM-DD: its own label ("Wed Jul 29") with the year nearest to when it was logged. "" when neither helps. */
export function pooledDate(label: string | undefined, created: string | undefined): string {
  const at = Date.parse((created ?? "").replace(" ", "T"))
  const m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})/.exec((label ?? "").replace(/^\s*(sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+/i, ""))
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
  if (!Number.isFinite(at)) return ""
  if (month < 0) return new Date(at).toISOString().slice(0, 10)
  const year = new Date(at).getUTCFullYear()
  const best = [year - 1, year, year + 1].map((y) => Date.UTC(y, month, Number(m![2]))).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]
  return new Date(best).toISOString().slice(0, 10)
}

const sideKey = (ids: string[]) => [...ids].sort().join(",")
const teamsKey = (date: string, a: string[], b: string[]) => `${date}|${[sideKey(a), sideKey(b)].sort().join("|")}`
const winners = (g: { teamA: string[]; teamB: string[]; winner?: unknown }) => (g.winner === "A" ? sideKey(g.teamA) : g.winner === "B" ? sideKey(g.teamB) : "")

/** One of Poolean's games as a game of this league: a result, with its baskets when it was scored live. */
export function gameFromPooled(r: PooledRow): Game | null {
  const teamA = r.teamA ?? []
  const teamB = r.teamB ?? []
  const date = pooledDate(r.date, r.created)
  if (!r.id || !date || r.statsLive || !teamA.length || !teamB.length || (r.winner !== "A" && r.winner !== "B")) return null
  const roster = new Set([...teamA, ...teamB])
  const baskets = (r.stats ?? []).filter((s) => s && s.player && roster.has(s.player) && POINTS[s.action ?? ""])
  const at = Date.parse((r.created ?? "").replace(" ", "T"))
  const last = Math.max(0, ...baskets.map((s) => s.at ?? 0))
  return {
    id: r.id,
    date,
    teamA: [...teamA],
    teamB: [...teamB],
    winner: r.winner,
    stats: [],
    scoringEvents: [],
    turnoverEvents: [],
    stealEvents: [],
    foulEvents: [],
    ...(baskets.length
      ? {
          liveScores: baskets.map((s) => ({ pid: s.player!, points: POINTS[s.action!], ...(s.id ? { bid: s.id } : {}), ...(s.at ? { at: s.at } : {}) })),
          startedAt: new Date(at).toISOString(),
          ...(last > at && last - at < DAY ? { endedAt: new Date(last).toISOString() } : {}),
        }
      : {}),
    ...(r.target ? { liveTarget: r.target } : {}),
    fromPoolean: true,
  }
}

/**
 * The league data with Poolean's games laid over it. `after` is the last day the old results list covers (poolean-seasons.json), whose
 * games are already counted from there. The same object comes back when there is nothing to add, so nothing is worked out again.
 */
export function withPooled(state: PooleanState, rows: PooledRow[], after: string, names: Record<string, string> = {}): PooleanState {
  if (!rows.length) return state
  const ids = new Set(state.games.map((g) => g.id))
  const twins = new Map<string, string[]>() // the league's own games by day and teams, each able to stand for one of Poolean's
  const rowIds = new Set(rows.map((r) => r.id))
  for (const g of state.games) {
    if (g.test || rowIds.has(g.id)) continue
    const k = teamsKey(g.date, g.teamA, g.teamB)
    twins.set(k, [...(twins.get(k) ?? []), winners(g)])
  }
  const sorted = [...rows].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created ?? "").localeCompare(b.created ?? ""))
  const fresh = sorted.flatMap((r) => {
    if (ids.has(r.id)) return []
    const g = gameFromPooled(r)
    return g && g.date > after ? [g] : []
  })
  // Same teams, same day: pair the ones with the same winner first, then any left.
  const taken = new Set<string>()
  for (const strict of [true, false]) {
    for (const g of fresh) {
      const left = twins.get(teamsKey(g.date, g.teamA, g.teamB))
      if (taken.has(g.id) || !left?.length) continue
      const i = strict ? left.indexOf(winners(g)) : 0
      if (i < 0) continue
      left.splice(i, 1)
      taken.add(g.id)
    }
  }
  const add = fresh.filter((g) => !taken.has(g.id)).sort((a, b) => a.date.localeCompare(b.date))
  if (!add.length) return state
  const known = new Set(state.players.map((p) => p.id))
  const players: Player[] = []
  for (const id of new Set(add.flatMap((g) => [...g.teamA, ...g.teamB]))) if (!known.has(id)) players.push({ id, name: names[id] ?? id, fromPoolean: true })
  return { ...state, games: [...state.games, ...add], players: players.length ? [...state.players, ...players] : state.players }
}

/** The league data as it is saved: without anything laid over it from Poolean. */
export function dropPooled(state: PooleanState): PooleanState {
  if (!state.games.some((g) => g.fromPoolean) && !state.players.some((p) => p.fromPoolean)) return state
  return { ...state, games: state.games.filter((g) => !g.fromPoolean), players: state.players.filter((p) => !p.fromPoolean) }
}

/** An edit made on the laid-over data, ready to save: a Poolean game the edit changed joins the league, the untouched ones are left out. */
export function settlePooled(before: PooleanState, after: PooleanState): PooleanState {
  if (!after.games.some((g) => g.fromPoolean) && !after.players.some((p) => p.fromPoolean)) return after
  const was = new Map(before.games.map((g) => [g.id, g]))
  const wasPlayer = new Map(before.players.map((p) => [p.id, p]))
  const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
  const plain = <T extends { fromPoolean?: boolean }>(x: T): T => {
    const rest = { ...x }
    delete rest.fromPoolean
    return rest
  }
  const games = after.games.flatMap((g) => (!g.fromPoolean ? [g] : same(g, was.get(g.id)) ? [] : [plain(g)]))
  const playing = new Set(games.flatMap((g) => [...g.teamA, ...g.teamB]))
  const players = after.players.flatMap((p) => (!p.fromPoolean ? [p] : playing.has(p.id) || !same(p, wasPlayer.get(p.id)) ? [plain(p)] : []))
  return { ...after, games, players }
}
