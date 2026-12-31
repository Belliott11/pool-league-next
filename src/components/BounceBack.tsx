import { useMemo } from "react"
import { forPlayer } from "@/lib/pronouns"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { bounceBack, LEAN, MIN_AFTER, THIN } from "@/lib/bounceBack"
import { playerName } from "@/lib/players"
import { signed } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Bounce-back (src/lib/bounceBack.ts): what a player's next play looks like after a miss or a turnover. A view beside Do players tire? on
// the Stats page's Trends tab, and on the Player page's History tab with their row picked out.

const pct = (x: number) => `${Math.round(x * 100)}%`

export function BounceBackCard({ state, highlight, onOpenPlayer }: { state: PooleanState; highlight?: string; onOpenPlayer?: (id: string) => void }) {
  const b = useMemo(() => bounceBack(state), [state])
  if (b.league.mistakes < 40 || b.rows.length < 3) return null
  const L = b.league
  const me = highlight ? b.rows.find((r) => r.id === highlight) : undefined
  if (highlight && !me) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Bounce-back</CardTitle>
        <Hint className="text-sm" text={<>
          After a player misses or turns it over, what their own next play in that game does. Their next shot's points against their usual points a
          shot (leaning on their usual by {LEAN} shots), and how often the next play is another miss or turnover against how often any play of
          theirs is. The league scores {L.afterPps.toFixed(2)} a shot right after a mistake against {L.pps.toFixed(2)} on every shot, and follows a
          mistake with another {pct(L.stackRate)} of the time against {pct(L.mistakeRate)} of all plays
          {Math.abs(L.afterPps - L.pps) < 0.05 && Math.abs(L.stackRate - L.mistakeRate) < 0.05 ? ", so across the league a mistake does not carry over" : ""}. Players need {MIN_AFTER} mistakes with a play after them; italics mean fewer than {THIN}.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && (
          <p>
            After a miss or turnover, {playerName(state, me.id)} scores {me.afterPps.toFixed(2)} a shot on the next one against {me.pps.toFixed(2)} usually
            ({signed(me.bounce, 2)}), and the next play is another miss or turnover {pct(me.stackRate)} of the time against {pct(me.mistakeRate)} of all
            {forPlayer(me.id, "their")} plays.
          </p>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Next shot</TableHead>
              <TableHead className="text-right">Change</TableHead>
              <TableHead className="text-right">Another one</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {b.rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell className={cn(r.thin && "italic")}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{playerName(state, r.id)}</button>
                  <span className="block text-xs text-muted-foreground">{r.mistakes} mistakes, usual {r.pps.toFixed(2)} a shot<span className="sm:hidden">, next {r.afterPps.toFixed(2)}</span></span>
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.afterPps.toFixed(2)}<span className="block text-xs text-muted-foreground">{r.afterShots} shots</span></TableCell>
                <TableCell className={cn("text-right font-semibold tabular-nums", r.bounce >= 0 ? "text-pos" : "text-neg")}>{signed(r.bounce, 2)}</TableCell>
                <TableCell className={cn("text-right tabular-nums", r.stackRate <= r.mistakeRate ? "text-pos" : "text-neg")}>
                  {pct(r.stackRate)}<span className="block text-xs text-muted-foreground">usually {pct(r.mistakeRate)}</span>
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="text-muted-foreground">League</TableCell>
              <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{L.afterPps.toFixed(2)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{signed(L.afterPps - L.pps, 2)}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{pct(L.stackRate)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
