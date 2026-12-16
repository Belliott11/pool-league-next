import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CLOSE, LEAN, MIN_SHOTS, shotQuality, THIN } from "@/lib/shotQuality"
import { signed } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Shot choice and shot making (src/lib/shotQuality.ts), on the Stats page's and the Player page's Shooting tabs after Scoring when guarded.
// Ranked by the two together; the Player page picks out its player with a line.

const tone = (n: number) => (n >= 0 ? "text-pos" : "text-neg")

export function ShotQualityCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const q = useMemo(() => shotQuality(state), [state])
  if (q.rows.length < 3) return null
  const me = highlight ? q.rows.find((r) => r.id === highlight) : undefined
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Shot choice and shot making</CardTitle>
        <Hint className="text-sm" text={<>
          Points a game from the shots a player picks, and from making them. Every 2 and 3 is worth what the league scores on that kind of
          shot: a 2 or a 3, close to the rim (a dunk or within {CLOSE} on the shot map) or not, and open, medium or heavily guarded. Shot choice
          is those expected points against as many of the league's average shot ({q.league.pps.toFixed(2)} points); shot making is what they
          scored against the expected points. Together they are points over average on 2s and 3s. Each kind of shot leans on its wider family
          by {LEAN} shots; players need {MIN_SHOTS} shots, and italics mean fewer than {THIN}.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && (
          <p>
            <span className="font-semibold">{me.name}</span>'s shots are worth {me.xpps.toFixed(2)} a shot to an average shooter, and they score{" "}
            {me.pps.toFixed(2)}: <span className={cn("font-semibold", tone(me.choice))}>{signed(me.choice)}</span> a game from shot choice,{" "}
            <span className={cn("font-semibold", tone(me.making))}>{signed(me.making)}</span> from making them.
          </p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right">Choice</TableHead>
              <TableHead className="text-right">Making</TableHead>
              <TableHead className="text-right">Both</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell className={cn(r.thin && "italic")}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                  <span className="block text-xs text-muted-foreground">{r.shots} shots</span>
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(r.choice))}>
                  {signed(r.choice)}<span className="block text-xs text-muted-foreground">{r.xpps.toFixed(2)} a shot</span>
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(r.making))}>
                  {signed(r.making)}<span className="block text-xs text-muted-foreground">{r.pps.toFixed(2)} a shot</span>
                </TableCell>
                <TableCell className="text-right tabular-nums font-semibold">{signed(r.choice + r.making)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
