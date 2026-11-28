import { Newspaper } from "lucide-react"
import { useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { useLabeledState } from "@/lib/labelsContext"
import { usePublishedStories } from "@/lib/published"
import { StoryList } from "@/components/StoryList"
import { seasonStories } from "@/lib/storylines"
import type { Update } from "@/lib/store"
import type { PooleanState } from "@/lib/types"

// The league's single-game records, with who holds each and when.

// Storylines for the season so far: who leads, the longest streak, the closest race.
export function SeasonStoriesCard({ state, update }: { state: PooleanState; update?: Update }) {
  const labeled = useLabeledState(state)
  const written = useMemo(() => seasonStories(labeled, (id) => playerName(state, id)), [labeled, state])
  const stories = usePublishedStories(state, update, "season", written)
  const [all, setAll] = useState(false)
  if (stories.length === 0) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="chyron flex items-center gap-2 font-display">
          <Newspaper aria-hidden className="size-4 text-accent" /> The season so far
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">Counts every finished game, so records here can differ from the Standings, which count only games with a box score and even teams.</p>
        <StoryList stories={all ? stories : stories.slice(0, 3)} state={state} />
        {stories.length > 3 && (
          <button type="button" className="self-start text-sm font-medium text-accent hover:underline" onClick={() => setAll(!all)}>
            {all ? "Show less" : `Show ${stories.length - 3} more`}
          </button>
        )}
      </CardContent>
    </Card>
  )
}
