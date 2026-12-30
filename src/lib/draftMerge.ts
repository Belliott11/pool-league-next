import type { PooleanState, SeasonTeamSet } from "./types"

// The editor and the captains can change the season teams at the same moment: a pick, an offer or an answer goes in through the
// season-draft function while the editor finishes the draft or approves a trade. The editor's save was then refused and the page asked whose
// copy to throw away: either answer lost something someone had just done (found by scripts/season-rehearsal.mjs, 2026-12-30). Now both are
// kept. `base` is the copy the editor's changes started from, so what each side changed is known: anything only one side changed is taken
// from that side. When both changed the same thing in different ways it gives null and the editor is asked, as before.

type Plain = Record<string, unknown>
const plain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v)
// Order of keys and missing against undefined do not count: the database hands objects back in its own order.
export function alike(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => alike(x, b[i]))
  if (!plain(a) || !plain(b)) return false
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!alike(a[k], b[k])) return false
  return true
}

const CLASH = Symbol("clash")
// Three-way: objects by key, lists of things with an id by id, everything else whole.
function merge(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (alike(mine, theirs) || alike(theirs, base)) return mine
  if (alike(mine, base)) return theirs
  if (plain(mine) && plain(theirs)) {
    const b = plain(base) ? base : {}
    const out: Plain = {}
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const v = merge(b[k], mine[k], theirs[k])
      if (v === CLASH) return CLASH
      if (v !== undefined) out[k] = v
    }
    return out
  }
  const ids = (l: unknown): l is { id: string }[] => Array.isArray(l) && l.every((x) => plain(x) && typeof x.id === "string")
  if (ids(mine) && ids(theirs)) {
    const b = new Map((ids(base) ? base : []).map((x) => [x.id, x])), m = new Map(mine.map((x) => [x.id, x])), t = new Map(theirs.map((x) => [x.id, x]))
    const order = [...mine, ...theirs.filter((x) => !m.has(x.id))].map((x) => x.id)
    const out: unknown[] = []
    for (const id of order) {
      const v = merge(b.get(id), m.get(id), t.get(id))
      if (v === CLASH) return CLASH
      if (v !== undefined) out.push(v)
    }
    return out
  }
  return CLASH
}

/** The season teams with both sides' changes, or null when they cannot both stand. */
export function mergeTeamSets(base: SeasonTeamSet[] | undefined, mine: SeasonTeamSet[] | undefined, theirs: SeasonTeamSet[] | undefined): SeasonTeamSet[] | null {
  // The time of the last pick is only a clock: the later one, never a reason to ask.
  const clock = (l?: SeasonTeamSet[]) => l?.map((s) => ({ ...s, lastPickAt: undefined }))
  const v = merge(clock(base) ?? [], clock(mine) ?? [], clock(theirs) ?? [])
  if (v === CLASH) return null
  const at = (id: string) => [mine, theirs].map((l) => l?.find((s) => s.id === id)?.lastPickAt ?? "").sort().at(-1)
  const sets = (v as SeasonTeamSet[]).map((s) => { const { lastPickAt: _, ...rest } = s; const last = at(s.id); return last ? { ...rest, lastPickAt: last } : rest })
  // Two moves of one player at once can leave them on two teams: that is for the editor to sort out.
  return sets.every((s) => { const all = s.teams.flatMap((t) => t.members); return new Set(all).size === all.length }) ? sets : null
}

/** This device's copy with what the draft room changed since `base`, or null when anything else changed too, or the two cannot both stand. */
export function adoptDraftRoom(mine: PooleanState, base: PooleanState | null, theirs: PooleanState): PooleanState | null {
  if (!base) return null
  const rest = (s: PooleanState) => ({ ...s, seasonTeamSets: undefined })
  if (!alike(rest(base), rest(theirs))) return null
  const sets = mergeTeamSets(base.seasonTeamSets, mine.seasonTeamSets, theirs.seasonTeamSets)
  return sets && { ...mine, seasonTeamSets: sets }
}
