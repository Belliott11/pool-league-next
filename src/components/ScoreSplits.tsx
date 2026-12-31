import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dumbbell } from "@/components/Dumbbell"
import { LATE, LEAN, MIN_SHOTS, MIN_SIDE, scoreSplits, THIN, type Situation } from "@/lib/scoreSplits"
import { signed } from "@/lib/format"
import type { PooleanState } from "@/lib/types"

// Shooting by the score (src/lib/scoreSplits.ts), on the Stats page's and the Player page's Shooting tabs after Shot choice and shot making.

const LABEL: Record<Situation, string> = { ahead: "Ahead", tied: "Tied", behind: "Behind", late: "Late" }
// Tied is mostly the first shot of a game, too few for anyone's own number, so it is only in the league line.
const SITUATIONS: Situation[] = ["ahead", "behind", "late"]

export function ScoreSplitsCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const s = useMemo(() => scoreSplits(state), [state])
  if (s.rows.length < 3) return null
  const me = highlight ? s.rows.find((r) => r.id === highlight) : undefined
  const best = me ? SITUATIONS.map((k) => ({ k, side: me.by[k] })).filter((x) => x.side).sort((a, b) => b.side!.lift - a.side!.lift) : []
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Shooting by the score</CardTitle>
        <Hint className="text-sm" text={<>
          Points a shot on 2s and 3s with their team ahead or behind before the shot, and late (either team within {LATE} of the
          target), against the player's own points a shot. The late gap leans toward none by {LEAN} shots. A situation shows from {MIN_SIDE} shots,
          players need {MIN_SHOTS}, and italics with hollow dots mean fewer than {THIN} ahead or behind. League: {(Object.keys(LABEL) as Situation[]).map((k) => `${LABEL[k].toLowerCase()} ${s.league[k].pps.toFixed(2)}`).join(", ")}.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && best.length > 0 && (
          <p>
            <span className="font-semibold">{me.name}</span> scores {me.pps.toFixed(2)} a shot. Best when {LABEL[best[0].k].toLowerCase()}{" "}
            ({best[0].side!.pps.toFixed(2)} on {best[0].side!.shots})
            {best.length > 1 && <>, least when {LABEL[best[best.length - 1].k].toLowerCase()} ({best[best.length - 1].side!.pps.toFixed(2)} on {best[best.length - 1].side!.shots})</>}.
          </p>
        )}
        <Dumbbell from="Behind" to="Ahead" highlight={highlight} onOpenPlayer={onOpenPlayer} rows={[
          { id: null, name: "League", from: s.league.behind.pps, to: s.league.ahead.pps, label: `League: ${s.league.behind.pps.toFixed(2)} a shot behind, ${s.league.ahead.pps.toFixed(2)} ahead`, note: <>Late {s.league.late.pps.toFixed(2)} on {s.league.late.shots}</> },
          ...s.rows.map((r) => {
            const { ahead, behind, late } = r.by
            return {
              id: r.id, name: r.name, from: behind?.pps ?? null, to: ahead?.pps ?? null, thin: Math.min(ahead?.shots ?? 0, behind?.shots ?? 0) < THIN,
              label: `${r.name}: ${behind ? `${behind.pps.toFixed(2)} a shot behind on ${behind.shots}` : "too few behind"}, ${ahead ? `${ahead.pps.toFixed(2)} ahead on ${ahead.shots}` : "too few ahead"}`,
              note: <>{behind ? `${behind.shots} behind` : `under ${MIN_SIDE} behind`}, {ahead ? `${ahead.shots} ahead` : `under ${MIN_SIDE} ahead`}{late && <>. Late {late.pps.toFixed(2)} on {late.shots} ({signed(late.lift)})</>}</>,
            }
          }),
        ]} />
      </CardContent>
    </Card>
  )
}
