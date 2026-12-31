import { useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dumbbell } from "@/components/Dumbbell"
import { Hint } from "@/components/Hint"
import { improving, LATELY, PART_LABEL } from "@/lib/improving"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"
import { signed } from "@/lib/format"

// Who's improving (improving.ts): the form rating's climb over each player's last few games, and the part of their game behind it.
export function ImprovingCard({ state, onOpenPlayer, limit }: { state: PooleanState; onOpenPlayer?: (id: string) => void; limit?: number }) {
  const rows = useMemo(() => improving(state), [state])
  if (rows.length < 2) return null
  const shown = limit ? rows.slice(0, limit) : rows
  return (
    <Card>
      <CardHeader>
        <CardTitle>Who's improving</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Hint text={`How far each player's form rating has moved over their last ${LATELY} games, and the part of their game that moved most. The rating leans on the league average, so one big night barely moves it; a climb here means several good games in a row. Players need more than ${LATELY} filmed games.`} />
        <Dumbbell from={`Before the last ${LATELY} games`} to="Now" kind="signed" unit="points added a game" onOpenPlayer={onOpenPlayer} rows={shown.map((r) => ({
          id: r.id, name: playerName(state, r.id), from: r.before, to: r.now,
          note: Math.abs(r.change) > 0.05 ? `Mostly ${PART_LABEL[r.change > 0 ? r.top : r.low]} (${signed(r.parts[r.change > 0 ? r.top : r.low])})` : undefined,
          label: `${playerName(state, r.id)}: ${signed(r.before)} before, ${signed(r.now)} now`,
        }))} />
      </CardContent>
    </Card>
  )
}
