import { bestClips, type Clip } from "@/lib/clips"
import type { PooleanState } from "@/lib/types"

// A still from a good play behind a mostly empty panel. The app hands over its state once per change; a panel picks one by its title, so the
// same panel always gets the same frame and neighbors differ. Editor-marked highlights come first, one per game for variety.
let art: { state: PooleanState; clips: Clip[] } | null = null
let last: PooleanState | null = null
let picked: PooleanState | null = null

// Cheap: it only remembers the state. The plays are picked the first time an empty panel asks (most pages have none), since ranking every
// game's clips cost about 60 ms on a phone at each new copy of the league data (2026-12-13).
export function setArt(state: PooleanState) {
  last = state
}

function pick(state: PooleanState) {
  if (state === picked) return
  picked = state
  // The plays that look like moments: dunks, shots on someone (blocks, beating a defender), and marked highlights, which are where the
  // celebrations are. Falls back to anything with a recording when a league has none of those yet.
  const show = bestClips(state, { limit: 6, perGame: 1, kinds: ["marked", "winner", "dunk", "contested", "block", "beat"] })
  const clips = show.length ? show : bestClips(state, { limit: 6, perGame: 1 })
  art = clips.length ? { state, clips } : null
}

export function artFor(title: string): { state: PooleanState; clip: Clip } | null {
  if (!last) return null
  pick(last)
  if (!art) return null
  let h = 0
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return { state: art.state, clip: art.clips[h % art.clips.length] }
}
