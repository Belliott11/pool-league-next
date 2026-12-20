import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { BOX_DEF, holdOut, MIN_GAMES, netRating, PER, PRIOR_SD, THIN } from "@/lib/netRating"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Adjusted net rating (src/lib/netRating.ts): on the Stats page's Winning tab after Win chance added, and on the Player page's Winning
// tab with that player's row picked out.

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`

export function NetRatingCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const fit = useMemo(() => netRating(state), [state])
  const check = useMemo(() => (fit.rows.length ? holdOut(state) : null), [state, fit])
  if (!fit.rows.length || (pid && !fit.rows.some((r) => r.id === pid))) return null
  const name = (id: string) => playerName(state, id)
  const beats = check && check.fit < check.even
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Net rating</CardTitle>
        <Hint className="text-sm" text={<>
          How many more points a player's team scores than it allows per {PER} trips with them in the game, with their teammates and
          opponents taken out: every player is fitted at once from the filmed games, so winning beside a strong player does not count as
          your own. Offense is points added to their team's trips, defense points kept off the other team's. Everyone leans toward a
          starting point (a spread of {PRIOR_SD} a side) until the games say otherwise: average on offense, and on defense
          {BOX_DEF === 0.5 ? "half" : `${BOX_DEF} times`} what their own guarding and stops add (Points added), so a good defender is not
          blamed for a teammate's man in a few games. The more games, the less the starting point matters. The range is the middle 80%. On court is the plain team
          margin with them, before taking teammates out. {MIN_GAMES}+ filmed games; italics under {THIN} trips.
          {check && <> Called from the other games, it {beats ? "beats" : "does not yet beat"} calling all {check.games} games even
          ({check.fit.toFixed(1)} against {check.even.toFixed(1)}, squared miss per trip), so read it as a lean.</>}
        </>} />
      </CardHeader>
      <CardContent className="text-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Offense</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Defense</TableHead>
              <TableHead className="hidden text-right sm:table-cell">On court</TableHead>
              <TableHead className="text-right">Net</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fit.rows.map((r, i) => (
              <TableRow key={r.id} className={cn(r.trips < THIN && "italic", r.id === pid && "bg-muted/60")}>
                <TableCell className="whitespace-normal">
                  <span className="mr-1 tabular-nums text-muted-foreground">{i + 1}.</span>
                  <button type="button" className={cn("font-medium hover:underline", r.id === pid && "font-semibold")} onClick={() => onOpenPlayer?.(r.id)}>{name(r.id)}</button>
                  <span className="block whitespace-normal text-xs text-muted-foreground">
                    {r.games} games, {r.trips} trips
                    <span className="sm:hidden">. Off {signed(r.off)}, def {signed(r.def)}, on court {signed(r.raw)}</span>
                  </span>
                </TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{signed(r.off)}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{signed(r.def)}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{signed(r.raw)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  <span className={cn("font-semibold", r.net >= 0 ? "text-pos" : "text-neg")}>{signed(r.net)}</span>
                  <span className="block whitespace-nowrap text-xs text-muted-foreground">{signed(r.lo)} to {signed(r.hi)}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
