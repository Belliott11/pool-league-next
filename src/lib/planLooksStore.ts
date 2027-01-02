import { useSyncExternalStore } from "react"
import { today } from "@/lib/fantasy"
import { addPick, type FocusKey, type Pick } from "@/lib/focus"
import { addCalls, type OwnCalls } from "@/lib/ownPlan"
import { addLook, readLooks, type PlanLooks } from "@/lib/planLooks"

// The phone's own copies of planLooks.ts (whose plan was opened), ownPlan.ts (what you said would work) and focus.ts (your one thing).
const LOOKS = "pooleanPlanLooks"
const CALLS = "pooleanOwnCalls"
const FOCUS = "pooleanFocus"

const listeners = new Set<() => void>()
const kept = new Map<string, { raw: string | null; value: unknown }>()
/** The saved value, the same object while the text is the same. Without storage it lasts the visit. */
function read<T extends object>(key: string): T {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    return (kept.get(key)?.value ?? {}) as T
  }
  const have = kept.get(key)
  if (have && (have.raw === raw || raw === null)) return have.value as T
  const value = readLooks(raw) as unknown as T
  kept.set(key, { raw, value })
  return value
}
function write(key: string, value: object) {
  const raw = JSON.stringify(value)
  kept.set(key, { raw, value })
  try {
    localStorage.setItem(key, raw)
  } catch {
    kept.set(key, { raw: null, value }) // no room or no storage: it lasts the visit
  }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const useKept = <T extends object>(key: string) => useSyncExternalStore(subscribe, () => read<T>(key))

export const planLooks = () => read<PlanLooks>(LOOKS)
export const markLook = (me: string, them: string) => {
  const had = planLooks(), next = addLook(had, me, them, today())
  if (next !== had) write(LOOKS, next)
}

export const useOwnCalls = () => useKept<OwnCalls>(CALLS)
export const makeCalls = (me: string, them: string, calls: string[], nights: string[]) => write(CALLS, addCalls(read<OwnCalls>(CALLS), me, them, today(), calls, nights))

const NONE: Pick[] = []
export const useFocus = (me: string) => useKept<Record<string, Pick[]>>(FOCUS)[me] ?? NONE
export const chooseFocus = (me: string, key: FocusKey | "") => {
  const all = read<Record<string, Pick[]>>(FOCUS)
  write(FOCUS, { ...all, [me]: addPick(all[me] ?? [], key, today()) })
}
