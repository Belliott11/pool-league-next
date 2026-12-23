import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { playerName } from "@/lib/players"
import { scoreQueue, useScoreQueue } from "@/lib/scoreQueue"
import type { PooleanState } from "@/lib/types"

// Baskets tapped on this phone that the game ended without (no signal until after someone finished it), so they are not lost quietly. Also
// where taps left over from the last visit start going out again.
export function RefusedBaskets({ state }: { state: PooleanState }) {
  const { refused } = useScoreQueue()
  useEffect(() => void scoreQueue.pump(), [])
  if (!refused.length) return null
  const one = refused.length === 1
  return (
    <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gold px-3 py-2 text-sm">
      <p className="min-w-0 flex-1 basis-60">
        {one ? "A basket" : `${refused.length} baskets`} on this phone did not count, because the game ended before {one ? "it" : "they"} could send. Tell the editor: {refused.map((o) => `${playerName(state, o.pid)} +${o.points}`).join(", ")}.
      </p>
      <Button variant="outline" className="h-11" onClick={() => scoreQueue.clearRefused()}>
        Got it
      </Button>
    </div>
  )
}
