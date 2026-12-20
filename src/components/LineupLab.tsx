import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { LEAN, lineupLab, MIN_GAMES, PER, THIN } from "@/lib/lineupLab"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Lineup lab (src/lib/lineupLab.ts): a view beside Best trios on the Stats page's Matchups tab, and the groups a player was part of on
// the Player page's Matchups tab. Points scored and allowed per ten trips for every pair or trio on one team, from the filmed games.

const one = (n: number) => n.toFixed(1)
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`

export function LineupLabCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [size, setSize] = useState<2 | 3>(2)
  const lab = useMemo(() => lineupLab(state, size), [state, size])
  const rows = pid ? lab.rows.filter((r) => r.ids.includes(pid)) : lab.rows
  const any = useMemo(() => lineupLab(state, 2).rows.some((r) => !pid || r.ids.includes(pid)), [state, pid])
  if (!any) return null
  const name = (id: string) => playerName(state, id)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `${name(pid)}'s lineups` : "Lineup lab"}</CardTitle>
        <Hint className="text-sm" text={<>
          Points each group scored and allowed per {PER} trips with the ball, from the filmed games they shared on one team (nobody subs, so
          that is every trip). The league scores {one(lab.league)}. Each side leans on the league's rate as if the group had {LEAN} more
          trips, and a group needs {MIN_GAMES} games together; rows in italics have under {THIN} trips. Records by wins are in Best trios.
        </>} />
        <div className="flex gap-2 pt-1" role="group" aria-label="Group size">
          {([2, 3] as const).map((s) => (
            <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}
              className={cn("min-h-11 rounded-md border px-3 text-sm", size === s ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
              {s === 2 ? "Pairs" : "Trios"}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="text-sm">
        {rows.length === 0 ? (
          <p className="text-muted-foreground">No {size === 2 ? "pair" : "trio"} has {MIN_GAMES} filmed games together yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{size === 2 ? "Pair" : "Trio"}</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Scored</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Allowed</TableHead>
                <TableHead className="text-right">Net</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const thin = Math.min(r.trips, r.oppTrips) < THIN
                return (
                  <TableRow key={r.ids.join()} className={cn(thin && "italic")}>
                    <TableCell>
                      {r.ids.map((id, i) => (
                        <span key={id}>
                          {i > 0 && ", "}
                          <button type="button" className={cn("font-medium hover:underline", id === pid && "font-semibold")} onClick={() => onOpenPlayer?.(id)}>{name(id)}</button>
                        </span>
                      ))}
                      <span className="block text-xs text-muted-foreground">
                        {r.wins}-{r.games - r.wins} over {r.trips} trips<span className="sm:hidden">, scored {one(r.off)}, allowed {one(r.def)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{one(r.off)}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{one(r.def)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums font-semibold", r.net >= 0 ? "text-pos" : "text-neg")}>{signed(r.net)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
