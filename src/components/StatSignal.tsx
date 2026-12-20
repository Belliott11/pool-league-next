import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { filters } from "@/lib/filters"
import { MIN_BEFORE, MIN_CALLS, MIN_HALF, MIN_PLAYERS, statSignal, type Signal } from "@/lib/statSignal"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Which stats mean something (src/lib/statSignal.ts): on the Stats page's Models tab. The Leaderboard shows one line of it per stat.

const settleText = (s: Signal) =>
  s.r === null ? "too few players" : s.settle === null ? "not yet" : `${Math.max(1, Math.round(s.settle))} ${Math.round(s.settle) === 1 ? "game" : "games"}`

export function StatSignalCard({ state }: { state: PooleanState }) {
  const f = JSON.stringify(filters())
  const rows = useMemo(() => statSignal(state), [state, f])
  if (!rows.length) return null
  // Most settled first, then the ones that do not settle yet.
  const sorted = [...rows].sort((a, b) => (a.settle ?? Infinity) - (b.settle ?? Infinity) || a.label.localeCompare(b.label))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Which stats mean something</CardTitle>
        <Hint className="text-sm" text={<>
          Two checks on each Leaderboard stat. Settles: each player's filmed games split into alternate halves, the stat worked out on
          each half, and the halves compared across players; a stat that is mostly skill agrees with itself. From that, the filmed games
          before a player's number is half them and half chance ({MIN_HALF}+ games a half, {MIN_PLAYERS}+ players; "not yet" when the
          halves do not agree at all). Calls winners: in each game, the team whose players had more of it in their earlier games
          ({MIN_BEFORE}+ each), how often it won; shown from {MIN_CALLS} games. Both follow the Filters menu. Wins, win rate and the models
          are left out (How good were the odds? scores the read, which calls games from results).
        </>} />
      </CardHeader>
      <CardContent className="text-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Stat</TableHead>
              <TableHead className="text-right">Settles after</TableHead>
              <TableHead className="text-right">Calls winners</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((s) => (
              <TableRow key={s.key} className={cn(s.players < 2 * MIN_PLAYERS && "italic")}>
                <TableCell className="whitespace-normal">
                  {s.label}
                  <span className="block text-xs text-muted-foreground">{s.players} players checked</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{settleText(s)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.calls >= MIN_CALLS ? `${Math.round((s.right / s.calls) * 100)}%` : "too few"}
                  <span className="block text-xs text-muted-foreground">{s.right} of {s.calls}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
