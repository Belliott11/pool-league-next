import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { guardedShooting, LEAN, MIN_SIDE, THIN, type Side } from "@/lib/guardedShooting"
import { signed } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Scoring when guarded (src/lib/guardedShooting.ts): each player's points a shot open against guarded, on the Stats page's and the Player
// page's Shooting tabs after Points against true shooting. Best when guarded first; the Player page picks out its player with a line.

const pps = (s: Side) => s.pps.toFixed(2)

export function GuardedShootingCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const g = useMemo(() => guardedShooting(state), [state])
  if (g.rows.length < 3) return null
  const me = highlight ? g.rows.find((r) => r.id === highlight) : undefined
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Scoring when guarded</CardTitle>
        <Hint className="text-sm" text={<>
          Points a shot when open against when guarded. Open is no contest, a light one, or the defender beaten; guarded is a medium or heavy
          contest. The league makes {pps(g.league.open)} a shot open and {pps(g.league.guarded)} guarded. Best guarded first, leaning on the
          league's rate as if each player had {LEAN} more guarded shots; players need {MIN_SIDE} shots each way, and italics mean fewer than{" "}
          {THIN} guarded. Adjusted is points a shot over the league's for a 2 or a 3 with every shooter and defender fitted together (the
          shooting side of Who stops whom's adjusted defense), so drawing good or weak defenders is taken out; Drew is how many points a shot
          the defenders they faced usually keep off (higher is tougher guarding).
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && (
          <p>
            Guarded, <span className="font-semibold">{me.name}</span> makes {pps(me.guarded)} a shot ({me.guarded.shots} shots) against{" "}
            {pps(me.open)} open ({me.open.shots}), a change of{" "}
            <span className={cn("font-semibold", me.change >= g.league.guarded.pps - g.league.open.pps ? "text-pos" : "text-neg")}>{signed(me.change, 2)}</span>
            . The league's change is {signed(g.league.guarded.pps - g.league.open.pps, 2)}.
            {me.adjusted !== null && me.faced !== null && <>
              {" "}With who guarded them taken out, they score{" "}
              <span className={cn("font-semibold", me.adjusted >= 0 ? "text-pos" : "text-neg")}>{signed(me.adjusted, 2)}</span> a shot against
              the league, and the defenders they drew keep off {signed(me.faced, 2)} a shot ({me.faced >= 0 ? "tougher" : "easier"} than average).
            </>}
          </p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right">Open</TableHead>
              <TableHead className="text-right">Guarded</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Change</TableHead>
              <TableHead className="text-right">Adjusted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {g.rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell className={cn(r.thin && "italic")}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                  <span className="block text-xs text-muted-foreground sm:hidden">change {signed(r.change, 2)}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{pps(r.open)}<span className="block text-xs text-muted-foreground">{r.open.shots} shots</span></TableCell>
                <TableCell className={cn("text-right tabular-nums font-semibold", r.guarded.pps >= g.league.guarded.pps ? "text-pos" : "text-neg")}>
                  {pps(r.guarded)}<span className="block text-xs font-normal text-muted-foreground">{r.guarded.shots} shots</span>
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{signed(r.change, 2)}</TableCell>
                <TableCell className={cn("text-right tabular-nums", r.adjusted === null ? "" : r.adjusted >= 0 ? "text-pos" : "text-neg")}>
                  {r.adjusted === null ? "-" : signed(r.adjusted, 2)}
                  {r.faced !== null && <span className="block text-xs text-muted-foreground">drew {signed(r.faced, 2)}</span>}
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="text-muted-foreground">League</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{pps(g.league.open)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{pps(g.league.guarded)}</TableCell>
              <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{signed(g.league.guarded.pps - g.league.open.pps, 2)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">0.00</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
