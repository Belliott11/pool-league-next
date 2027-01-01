// Which gameplans somebody opened, and when (asked 2027-01-01: "something that needs to be opened by the user and they only get feedback if
// they look"). Kept on the phone that opened them, never shared. "Did the plan work?" covers only the opponents whose plan was opened after
// the last filmed night and no later than the day of this one.

export type PlanLooks = Record<string, Record<string, string[]>> // who opened it, whose plan, the days
const KEEP = 12

export function addLook(looks: PlanLooks, me: string, them: string, day: string): PlanLooks {
  const had = looks[me]?.[them] ?? []
  return had.includes(day) ? looks : { ...looks, [me]: { ...looks[me], [them]: [...had, day].sort().slice(-KEEP) } }
}

/** The opponents whose plan was opened for a night. `nights` is every filmed night of theirs, in any order. */
export function lookedFor(looks: PlanLooks, me: string, date: string, nights: string[]): Set<string> {
  const last = nights.filter((d) => d < date).sort().at(-1) ?? ""
  return new Set(Object.entries(looks[me] ?? {}).filter(([, days]) => days.some((d) => d > last && d <= date)).map(([them]) => them))
}

/** Whatever was kept, or nothing when it cannot be read. */
export function readLooks(raw: string | null | undefined): PlanLooks {
  try {
    const x = JSON.parse(raw ?? "{}")
    return x && typeof x === "object" && !Array.isArray(x) ? x : {}
  } catch {
    return {}
  }
}
