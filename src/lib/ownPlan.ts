import { AREAS, type Area, type Plan, type Tip } from "@/lib/gameplan"
import { forPlayer } from "@/lib/pronouns"

// Your own plan (asked 2027-01-01): before the Gameplan shows its numbers for somebody, you say what you think will work, up to MAX_CALLS
// things, or skip it. Once you have seen the numbers the call is locked until your next filmed night, when planCheck.ts holds both your
// calls and the app's lines against what happened. Kept on the phone that made them, like planLooks.ts.

export const MAX_CALLS = 2
export interface Call { id: string; key: string; area?: Area; group: string; chip: string; say: string }
const CHIP: Record<Area, string> = { close: "Close shots", mid: "Longer 2s", three: "3s", catch: "Off the catch", drive: "Drives", move: "Their own move" }
const areas = Object.keys(AREAS) as Area[]
export const CALLS: Call[] = [
  ...areas.map((a) => ({ id: `take:${a}`, key: "take", area: a, group: "Take away", chip: CHIP[a], say: AREAS[a].take })),
  ...areas.map((a) => ({ id: `leave:${a}`, key: "leave", area: a, group: "Live with", chip: CHIP[a], say: AREAS[a].leave })),
  { id: "contest", key: "contest", group: "Or", chip: "Get a hand up", say: "Get a hand up every time" },
  { id: "press", key: "press", group: "Or", chip: "Press the ball", say: "Press the ball" },
  { id: "clock", key: "clock", group: "Or", chip: "Use up the clock", say: "Make them use the clock" },
  { id: "attack", key: "attack", group: "Or", chip: "Go at them", say: "Go at them" },
]
export const CALL_GROUPS = ["Take away", "Live with", "Or"]

/** A tap on a call: picked, put back, or nothing when two are already picked. Taking a shot away and living with it cannot both be picked. */
export function toggleCall(picked: string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((x) => x !== id)
  const [key, area] = id.split(":")
  const rest = area ? picked.filter((x) => x !== `${key === "take" ? "leave" : "take"}:${area}`) : picked
  return rest.length >= MAX_CALLS ? picked : [...rest, id]
}

/** What a line or a call is, the same for both: "take:three", "press". */
export const askId = (t: Pick<Tip, "key" | "area">) => (t.area ? `${t.key}:${t.area}` : t.key)

/** Your call above the plan: "Close out on the 3, and press the ball." and whether the numbers agree. Null when you skipped. */
export function calledIt(plan: Plan, calls: string[]): { said: string; against: string } | null {
  const mine = CALLS.filter((c) => calls.includes(c.id))
  if (!mine.length) return null
  const app = new Set([...plan.stop, ...plan.score].map(askId)), both = mine.filter((c) => app.has(c.id)).length
  const said = forPlayer(plan.id, mine.map((c, i) => (i ? c.say[0].toLowerCase() + c.say.slice(1) : c.say)).join(", and "))
  return { said: `${said}.`, against: both === mine.length ? "The numbers say the same." : both ? "The numbers back one of them." : "The numbers say something else." }
}

export interface Made { day: string; calls: string[] } // no calls: skipped, straight to the numbers
export type OwnCalls = Record<string, Record<string, Made[]>> // who called it, about whom
const KEEP = 12

/** The call made for a night: after the last filmed night before it, and no later than its day. */
function made(all: OwnCalls, me: string, them: string, after: string, until: string): Made | null {
  return all[me]?.[them]?.find((m) => m.day > after && m.day <= until) ?? null
}
const lastBefore = (nights: string[], date: string) => nights.filter((d) => d < date).sort().at(-1) ?? ""

/** The call standing for the next night, or null when it has not been made yet. `nights`: every filmed night of theirs. */
export const standing = (all: OwnCalls, me: string, them: string, nights: string[]) => made(all, me, them, [...nights].sort().at(-1) ?? "", "9999")

export function addCalls(all: OwnCalls, me: string, them: string, day: string, calls: string[], nights: string[]): OwnCalls {
  if (standing(all, me, them, nights)) return all // locked
  return { ...all, [me]: { ...all[me], [them]: [...(all[me]?.[them] ?? []), { day, calls: calls.slice(0, MAX_CALLS) }].slice(-KEEP) } }
}

/** Everybody called for one night, skips left out. */
export function callsFor(all: OwnCalls, me: string, date: string, nights: string[]): Map<string, string[]> {
  const after = lastBefore(nights, date)
  return new Map(Object.keys(all[me] ?? {}).flatMap((them) => { const m = made(all, me, them, after, date); return m?.calls.length ? [[them, m.calls] as const] : [] }))
}

/** "Reading players so far: you 3 of 5, the app 4 of 6." */
export const recordWords = (r: { you: [number, number]; app: [number, number] }) => (r.you[1] ? `Reading players so far: you ${r.you[0]} of ${r.you[1]}, the app ${r.app[0]} of ${r.app[1]}.` : "")
