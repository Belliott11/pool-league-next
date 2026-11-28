import type { PooleanState, Rsvp } from "@/lib/types"

// Kept apart from nightPreview.ts so the Games home can ask for the next signed-up night without loading the night preview's headline code.
const localToday = () => new Date().toLocaleDateString("en-CA")

// The next night people have signed up for: the earliest RSVP that is today or later.
export function upcomingRsvp(state: PooleanState, today = localToday()): Rsvp | null {
  return [...(state.rsvps ?? [])].filter((r) => r.date >= today && r.playerIds.length > 0).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
}
