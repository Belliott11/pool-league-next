import { useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Hint } from "@/components/Hint"
import { LEAN, LONG, ringRust, type PlayerRust } from "@/lib/ringRust"
import { playerName } from "@/lib/players"
import { signed } from "@/lib/format"
import type { PooleanState } from "@/lib/types"

// Ring rust (ringRust.ts): the league's shooting by how long players had been off, and who plays better or worse after a long break.
export function RingRustCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const r = useMemo(() => ringRust(state), [state])
  if (r.bands.length < 2) return null
  const rusty = [...r.players].reverse().filter((p) => p.gap < -0.25).slice(0, 3)
  const fresh = r.players.filter((p) => p.gap > 0.25).slice(0, 3)
  const verdict = r.real
    ? r.long.pps < r.short.pps
      ? `Long breaks show: ${r.long.pps.toFixed(2)} points a shot after ${LONG} days or more off, against ${r.short.pps.toFixed(2)} after a shorter break, more than chance would make.`
      : `Players come back sharper: ${r.long.pps.toFixed(2)} points a shot after ${LONG} days or more off, against ${r.short.pps.toFixed(2)} after a shorter break, more than chance would make.`
    : `No sign of rust yet: ${r.short.pps.toFixed(2)} points a shot after a break under ${LONG} days, ${r.long.pps.toFixed(2)} after a longer one, a gap chance alone could make.`
  const who = (list: PlayerRust[]) =>
    list.map((p, i) => (
      <span key={p.id}>
        {i > 0 && ", "}
        <button type="button" className="hover:underline" onClick={() => onOpenPlayer(p.id)}>
          {playerName(state, p.id)}
        </button>{" "}
        ({signed(p.gap)})
      </span>
    ))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ring rust</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Hint text={`Each filmed game, for each player, counts the days since their last night on record, filmed or not. The league's shots by how long the break was. Players: Points added a game after ${LONG} days or more off against a shorter break, leaned toward no difference by ${LEAN} games.`} />
        <p>{verdict}</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Days off</TableHead>
              <TableHead className="text-right">Pts a shot</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Made</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Shots</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.bands.map((b) => (
              <TableRow key={b.key}>
                <TableCell>
                  {b.label}
                  <span className="block text-xs text-muted-foreground sm:hidden">
                    {Math.round(b.fg * 100)}% made, {b.shots} shots
                  </span>
                </TableCell>
                <TableCell className={`text-right tabular-nums ${b.shots < 30 ? "italic" : ""}`}>{b.pps.toFixed(2)}</TableCell>
                <TableCell className={`hidden text-right tabular-nums sm:table-cell ${b.shots < 30 ? "italic" : ""}`}>{Math.round(b.fg * 100)}%</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{b.shots}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {fresh.length > 0 && <p><span className="text-muted-foreground">Better after a long break: </span>{who(fresh)}</p>}
        {rusty.length > 0 && <p><span className="text-muted-foreground">Rustier after a long break: </span>{who(rusty)}</p>}
        <p className="text-xs text-muted-foreground">
          Italics: under 30 shots. Player numbers are Points added a game, after a long break less after a short one, leaned toward no difference.
          {r.players.length === 0 && " Nobody has filmed games after both a short and a long break yet."}
        </p>
      </CardContent>
    </Card>
  )
}
