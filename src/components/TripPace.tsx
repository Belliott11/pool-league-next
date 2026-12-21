import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LEAN, LONG, MIN_SHOTS, QUICK, THIN, tripPace, type Bucket } from "@/lib/tripPace"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Quick or patient trips (src/lib/tripPace.ts), on the Stats page's and the Player page's Shooting tabs after Shot choice and shot making.
// Ranked by points a shot on long trips (leaned on the league's); the Player page picks out its player with a line.

const pps = (b: Bucket) => (b.shots ? b.pps.toFixed(2) : "-")

export function TripPaceCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const t = useMemo(() => tripPace(state), [state])
  if (t.league.shots < 20 || t.rows.length < 3) return null
  const L = t.league.buckets
  const backRate = t.league.back.ended ? t.league.back.points / t.league.back.ended : 0
  const me = highlight ? t.rows.find((r) => r.id === highlight) : undefined
  const tone = (v: number, base: number) => (v >= base ? "text-pos" : "text-neg")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Quick or patient trips</CardTitle>
        <Hint className="text-sm" text={<>
          Points a shot by how long the team had had the ball: quick is under {QUICK} seconds since it changed hands, long is {LONG} or more.
          The league scores {L.quick.pps.toFixed(2)} quick, {L.middle.pps.toFixed(2)} in between and {L.long.pps.toFixed(2)} on long trips, so a
          trip that drags usually ends in a bad shot. Second chances after an offensive rebound are left out. Given back is what the other team
          scored on a quick shot right after the player missed or turned it over, per time ({backRate.toFixed(2)} for the league). Ranked by long
          trips, leaning on the league's rate by {LEAN} shots; players need {MIN_SHOTS} timed shots, and italics mean fewer than {THIN}.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && (
          <p>
            <span className="font-semibold">{me.name}</span> scores {pps(me.buckets.quick)} a shot on quick trips ({me.buckets.quick.shots}) and{" "}
            <span className={cn("font-semibold", tone(me.buckets.long.pps, L.long.pps))}>{pps(me.buckets.long)}</span> on long ones ({me.buckets.long.shots}),
            and {Math.round(me.longShare * 100)}% of their shots come late. After their misses and turnovers the other team scored{" "}
            {me.backPer.toFixed(2)} quick points a time.
          </p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right">Quick</TableHead>
              <TableHead className="hidden text-right sm:table-cell">In between</TableHead>
              <TableHead className="text-right">Long</TableHead>
              <TableHead className="text-right">Given back</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {t.rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell className={cn(r.thin && "italic")}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                  <span className="block text-xs text-muted-foreground">{r.shots} shots, {Math.round(r.longShare * 100)}% late<span className="sm:hidden">, between {pps(r.buckets.middle)}</span></span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{pps(r.buckets.quick)}<span className="block text-xs text-muted-foreground">{r.buckets.quick.shots}</span></TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{pps(r.buckets.middle)}<span className="block text-xs text-muted-foreground">{r.buckets.middle.shots}</span></TableCell>
                <TableCell className={cn("text-right tabular-nums font-semibold", tone(r.leaned.long, L.long.pps))}>
                  {pps(r.buckets.long)}<span className="block text-xs font-normal text-muted-foreground">{r.buckets.long.shots}</span>
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", r.backPer <= backRate ? "text-pos" : "text-neg")}>
                  {r.backPer.toFixed(2)}<span className="block text-xs text-muted-foreground">{r.back.ended} times</span>
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="text-muted-foreground">League</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{pps(L.quick)}</TableCell>
              <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{pps(L.middle)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{pps(L.long)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{backRate.toFixed(2)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
