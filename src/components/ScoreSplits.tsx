import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LATE, LEAN, MIN_SHOTS, MIN_SIDE, scoreSplits, THIN, type Situation } from "@/lib/scoreSplits"
import { signed } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Shooting by the score (src/lib/scoreSplits.ts), on the Stats page's and the Player page's Shooting tabs after Shot choice and shot making.

const LABEL: Record<Situation, string> = { ahead: "Ahead", tied: "Tied", behind: "Behind", late: "Late" }
// Tied is mostly the first shot of a game, too few for anyone's own number, so it is only in the league line.
const SITUATIONS: Situation[] = ["ahead", "behind", "late"]
const tone = (n: number) => (Math.abs(n) < 0.05 ? "text-muted-foreground" : n > 0 ? "text-pos" : "text-neg")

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
          target), against the player's own points a shot. The gap leans toward none by {LEAN} shots. A situation shows from {MIN_SIDE} shots,
          players need {MIN_SHOTS}, and italics mean fewer than {THIN} in that situation. League: {(Object.keys(LABEL) as Situation[]).map((k) => `${LABEL[k].toLowerCase()} ${s.league[k].pps.toFixed(2)}`).join(", ")}.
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
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 z-10 bg-card">Player</TableHead>
                {SITUATIONS.map((k) => <TableHead key={k} className="text-right">{LABEL[k]}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {s.rows.map((r) => (
                <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                  <TableCell className={cn("sticky left-0 z-10", r.id === highlight ? "bg-muted" : "bg-card")}>
                    <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                    <span className="block text-xs text-muted-foreground">{r.pps.toFixed(2)} a shot, {r.shots}</span>
                  </TableCell>
                  {SITUATIONS.map((k) => {
                    const c = r.by[k]
                    return (
                      <TableCell key={k} className={cn("text-right tabular-nums", c && c.shots < THIN && "italic")}>
                        {c ? <>
                          <span className={tone(c.lift)}>{signed(c.lift)}</span>
                          <span className="block text-xs text-muted-foreground">{c.pps.toFixed(2)} on {c.shots}</span>
                        </> : <span className="text-muted-foreground">too few</span>}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
