import { useSyncExternalStore } from "react"
import type { Bet } from "@/lib/bets"
import type { FantasyPick } from "@/lib/fantasy"
import { exampleSeasonTeams } from "@/lib/seasonTeams"
import type { PooleanState } from "@/lib/types"

export { EXAMPLE_SET, exampleSeasonTeams } from "@/lib/seasonTeams"
export { exampleFantasy, exampleName, isExampleVoter } from "@/lib/fantasy"

// Preview of hidden features (asked 2026-12-17: "let me test any feature that stays hidden"). An editor's switch, kept on the phone, that
// shows the cards waiting for their season (weekly fantasy, season futures, finals night) with example data where the league has none.
// Everything done while it is on stays on this phone: fantasy picks and bets go to a local list instead of the database, and edits to the
// league data go to a copy here, never to `persist` or the cloud. Turning it off throws all of it away.

const KEY = "pooleanPreview"
const SAVES = "pooleanPreviewSaves"
const EVENT = "poolean:preview"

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
    const set = exampleSeasonTeams(s)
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

