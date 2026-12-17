import { useSyncExternalStore } from "react"
import type { Bet } from "@/lib/bets"
import { CAP, ROSTER, rosterCost, salaries, weekOf, type FantasyPick } from "@/lib/fantasy"
import { powerOf } from "@/lib/matchup"
import { COLORS } from "@/lib/seasonTeams"
import type { PooleanState, SeasonTeamSet } from "@/lib/types"

// Preview of hidden features (asked 2026-12-17: "let me test any feature that stays hidden"). An editor's switch, kept on the phone, that
// shows the cards waiting for their season (weekly fantasy, season futures, finals night) with example data where the league has none.
// Everything done while it is on stays on this phone: fantasy picks and bets go to a local list instead of the database, and edits to the
// league data go to a copy here, never to `persist` or the cloud. Turning it off throws all of it away.

const KEY = "pooleanPreview"
const SAVES = "pooleanPreviewSaves"
const EVENT = "poolean:preview"
export const EXAMPLE_SET = "st_preview"
const EXAMPLE_VOTER = "example-"

export interface PreviewSaves { fantasy: FantasyPick[]; bets: Bet[] }

const get = (k: string): string | null => {
  try { return globalThis.localStorage?.getItem(k) ?? null } catch { return null }
}
const put = (k: string, v: string | null) => {
  try {
    if (v === null) globalThis.localStorage?.removeItem(k)
    else globalThis.localStorage?.setItem(k, v)
  } catch { /* private mode or full: the preview still works for this visit */ }
}
const tell = () => {
  try { globalThis.window?.dispatchEvent(new Event(EVENT)) } catch { /* no window in tests */ }
}

let on = get(KEY) === "1"
// Edits made under preview, by top-level key of the league data (each kept whole), in memory only: the league data is too big to copy into
// the phone's storage, and a reload starting from the real data is the safer surprise.
let overrides: Partial<PooleanState> = {}

export const previewOn = (): boolean => on

export function setPreview(value: boolean) {
  on = value
  put(KEY, value ? "1" : null)
  if (!value) {
    put(SAVES, null)
    overrides = {}
  }
  tell()
}

export function previewSaves(): PreviewSaves {
  try {
    const s = JSON.parse(get(SAVES) ?? "{}") as Partial<PreviewSaves>
    return { fantasy: s.fantasy ?? [], bets: s.bets ?? [] }
  } catch {
    return { fantasy: [], bets: [] }
  }
}

export function keepPreview(change: Partial<PreviewSaves>) {
  put(SAVES, JSON.stringify({ ...previewSaves(), ...change }))
}

export function keepFantasy(pick: FantasyPick) {
  keepPreview({ fantasy: [...previewSaves().fantasy.filter((p) => !(p.week === pick.week && p.voter === pick.voter)), pick] })
}

export function keepBet(bet: Bet) {
  const same = (b: Bet) => b.gameId === bet.gameId && b.kind === bet.kind && b.key === bet.key && b.voter === bet.voter
  keepPreview({ bets: [...previewSaves().bets.filter((b) => !same(b)), bet] })
}

export function usePreview(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb)
      return () => window.removeEventListener(EVENT, cb)
    },
    previewOn,
    () => false,
  )
}

/** The league data as the preview shows it: an example season-team set when none is open, then this phone's preview edits. */
export function withPreview(state: PooleanState): PooleanState {
  if (!on) return state
  let s = state
  if (!(s.seasonTeamSets ?? []).some((x) => !x.to)) {
    const set = exampleSet(s)
    if (set) s = { ...s, seasonTeamSets: [...(s.seasonTeamSets ?? []), set] }
  }
  return { ...s, ...overrides }
}

/** An edit while the preview is on: applied to the preview's copy, never saved. Returns what the page should show. */
export function previewEdit(base: PooleanState, fn: (s: PooleanState) => PooleanState): PooleanState {
  const before = withPreview(base)
  const after = fn(before)
  for (const k of Object.keys(after) as (keyof PooleanState)[]) {
    if (after[k] !== before[k]) (overrides as Record<string, unknown>)[k] = after[k]
  }
  return withPreview(base)
}

export const isExampleVoter = (voter: string): boolean => voter.startsWith(EXAMPLE_VOTER)
export const exampleName = (voter: string): string => `Example ${voter.slice(EXAMPLE_VOTER.length)}`

const CAPTAINS = ["adam", "ben", "reilly", "phillip"]

/** Four drafted teams from everyone who has played, captains as named for 2027, the rest dealt by power ranking like a snake draft. */
function exampleSet(state: PooleanState): SeasonTeamSet | null {
  const games = state.games.filter((g) => !g.test && !g.liveInProgress)
  if (!games.length) return null
  const played = new Set(games.flatMap((g) => [...g.teamA, ...g.teamB]))
  const known = new Set(state.players.map((p) => p.id))
  const captains = CAPTAINS.filter((id) => known.has(id))
  for (const id of [...played].sort()) if (captains.length < 4 && !captains.includes(id)) captains.push(id)
  if (captains.length < 2) return null
  const rest = [...played].filter((id) => !captains.includes(id)).sort((a, b) => (powerOf(b) ?? 0) - (powerOf(a) ?? 0) || a.localeCompare(b))
  const members = captains.map((c) => [c])
  rest.forEach((id, i) => {
    const round = Math.floor(i / captains.length)
    const at = i % captains.length
    members[round % 2 ? captains.length - 1 - at : at].push(id)
  })
  const from = games.map((g) => g.date).sort()[0]
  return {
    id: EXAMPLE_SET,
    from,
    drafting: false,
    nights: 12,
    teams: captains.map((c, i) => ({ id: `${EXAMPLE_SET}_t${i + 1}`, name: `Example ${i + 1}`, color: COLORS[i % COLORS.length], captain: c, members: members[i] })),
  }
}

/** Three example fantasy rosters, under the cap, for the latest week with games, so a locked week and the table have something in them. */
export function exampleFantasy(state: PooleanState): { week: string; picks: FantasyPick[] } | null {
  const games = state.games.filter((g) => !g.test && !g.liveInProgress)
  if (!games.length) return null
  const week = weekOf(games.map((g) => g.date).sort().at(-1)!)
  const prices = new Map([...salaries(state, week)].map(([id, v]) => [id, v.salary]))
  const ids = [...new Set(games.filter((g) => weekOf(g.date) === week).flatMap((g) => [...g.teamA, ...g.teamB]))].sort()
  const triples: string[][] = []
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) for (let c = b + 1; c < ids.length; c++) {
    const t = [ids[a], ids[b], ids[c]]
    if (rosterCost(t, prices) <= CAP) triples.push(t)
  }
  if (triples.length < 3 || ROSTER !== 3) return null
  triples.sort((x, y) => rosterCost(y, prices) - rosterCost(x, prices) || x.join().localeCompare(y.join()))
  const chosen = [triples[0], triples[Math.floor(triples.length / 2)], triples.at(-1)!]
  return { week, picks: chosen.map((players, i) => ({ week, voter: `${EXAMPLE_VOTER}${i + 1}`, players })) }
}
