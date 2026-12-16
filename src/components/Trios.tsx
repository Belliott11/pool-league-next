import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { playerName } from "@/lib/players"
import { LEAN, leagueResults, MIN_GAMES, trioBoard } from "@/lib/trios"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Best trios (src/lib/trios.ts): a view beside How even were the teams? and Strength of schedule on the Stats page's Matchups tab, and the
// trios a player has been part of on the Player page's Matchups tab. Every result counts, whatever the filters, like records.

const pct = (n: number) => `${Math.round(n * 100)}%`
const lift = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(Math.round(n * 100))}`

export function TriosCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const all = useMemo(() => trioBoard(leagueResults(state)), [state])
  const rows = pid ? all.filter((t) => t.ids.includes(pid)) : all
  if (rows.length < (pid ? 1 : 3)) return null
  const name = (id: string) => playerName(state, id)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `${name(pid)}'s trios` : "Best trios"}</CardTitle>
        <Hint className="text-sm" text={<>
          Three players on the same team, over every result on record. Win rates lean toward even as if each trio had {LEAN} more games split
          down the middle, and need {MIN_GAMES} games together. The last column is how much better the trio won than the three
          did on average in all their games.
        </>} />
      </CardHeader>
      <CardContent className="text-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Trio</TableHead>
              <TableHead className="text-right">Together</TableHead>
              <TableHead className="text-right">vs usual</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((t) => (
              <TableRow key={t.ids.join()}>
                <TableCell>
                  {t.ids.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ", "}
                      <button type="button" className={cn("font-medium hover:underline", id === pid && "font-semibold")} onClick={() => onOpenPlayer?.(id)}>{name(id)}</button>
                    </span>
                  ))}
                </TableCell>
                <TableCell className="text-right tabular-nums">{t.record[0]}-{t.record[1]}<span className="block text-xs text-muted-foreground">{pct(t.share)} leaned</span></TableCell>
                <TableCell className={cn("text-right tabular-nums font-semibold", t.lift >= 0 ? "text-pos" : "text-neg")}>
                  {lift(t.lift)}<span className="block text-xs font-normal text-muted-foreground">their own {pct(t.alone)}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
