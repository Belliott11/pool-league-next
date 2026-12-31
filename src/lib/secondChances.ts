import { computeSecondChanceConversions } from "./legacy-core"

// Second chances as a picture (2026-12-31, in place of the classic "Second-Chance Conversion" table): each player's offensive rebounds, and
// how many led to a basket they made or set up soon after. The counts are the classic layer's own (its rows, its time window). A rebound with no
// video time cannot be checked, so it is shown apart instead of counting as a miss.

export const MIN_BOARDS = 5 // offensive rebounds with a video time before the share means anything

export interface SecondChance {
  id: string
  boards: number // offensive rebounds
  scored: number // led to a basket they made or set up
  nothing: number
  untimed: number // no video time, so nobody can tell
  share: number | null // scored over the ones with a time
}

/** Most offensive rebounds first, from the classic layer as it was last synced. */
export function secondChances(): SecondChance[] {
  return (computeSecondChanceConversions() as unknown as { player: { id: string }; oreb: number; converted: number; noTimestamp: number }[]).map((r) => {
    const timed = r.oreb - r.noTimestamp
    return { id: r.player.id, boards: r.oreb, scored: r.converted, nothing: timed - r.converted, untimed: r.noTimestamp, share: timed ? r.converted / timed : null }
  })
}
