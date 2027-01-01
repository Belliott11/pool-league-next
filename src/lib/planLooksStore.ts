import { today } from "@/lib/fantasy"
import { addLook, readLooks, type PlanLooks } from "@/lib/planLooks"

// The phone's own copy of planLooks.ts.
const KEY = "pooleanPlanLooks"

export function planLooks(): PlanLooks {
  try {
    return readLooks(localStorage.getItem(KEY))
  } catch {
    return {}
  }
}

export function markLook(me: string, them: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(addLook(planLooks(), me, them, today())))
  } catch {
    // No room or no storage: the plan still opens, it is only not checked later.
  }
}
