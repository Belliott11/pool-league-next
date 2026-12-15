import { bestClips, type Clip } from "@/lib/clips"
import type { PooleanState } from "@/lib/types"

// A player's mixtape: their own best plays, best first, two from a game at most, no stills, and only moments that go well for them
// (asked 2026-12-15: "make mixtapes only include positive moments for that player"). bestClips already leaves out a clip rough for the
// player or for whoever made the play (a bad look, a lowlight, a note that has them on the wrong end).
export function mixtapePlays(state: PooleanState, pid: string, limit: number): Clip[] {
  return bestClips(state, { pid, limit: 40, perGame: 2 })
    .filter((c) => c.playerId === pid && c.kind !== "still" && !c.rough?.includes(pid))
    .slice(0, limit)
}
