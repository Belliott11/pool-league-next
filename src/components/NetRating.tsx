import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { BOX_DEF, holdOut, MIN_GAMES, netRating, PER, PRIOR_SD, THIN, type NetRow } from "@/lib/netRating"
import { FACTOR_LABEL } from "@/lib/insight"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Adjusted net rating (src/lib/netRating.ts): on the Stats page's Winning tab after Win chance added, and on the Player page's Winning
// tab with that player's row picked out.

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`

export function NetRatingCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [view, setView] = useState<"net" | "parts">("net")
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
          {BOX_DEF === 0.5 ? "half" : `${BOX_DEF} times`} what their own guarding, forced turnovers and defensive rebounds add, so a good defender is not
          blamed for a teammate's man in a few games. The more games, the less the starting point matters. The range is the middle 80%. On court is the plain team
          margin with them, before taking teammates out. {MIN_GAMES}+ filmed games; italics under {THIN} trips.
          {check && <> Called from the other games, it {beats ? "beats" : "does not yet beat"} calling all {check.games} games even
          ({check.fit.toFixed(1)} against {check.even.toFixed(1)}, squared miss per trip), so read it as a lean.</>}
          {" "}By part splits each net the way What decided games splits a margin, with teammates and opponents taken out: shot quality
          (how good the shots were, for their team and against it), shot making (points beyond that), turnovers and offensive rebounds
          (each worth the league's points a shot). Under each part, offense then defense. Expected is the net without shot making, the part most like luck over a few games; it does not call held-out games better yet.
        </>} />
        <div className="flex gap-2 pt-1" role="group" aria-label="Net rating view">
          {(["net", "parts"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cn("min-h-11 rounded-md border px-3 text-sm", view === v ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
              {v === "net" ? "Net" : "By part"}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="text-sm">
        {view === "parts" ? <PartsTable rows={fit.rows} pid={pid} name={name} onOpenPlayer={onOpenPlayer} /> : <Table>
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
        </Table>}
      </CardContent>
    </Card>
  )
}

const SHOWN = ["quality", "making", "turnovers", "rebounds"] as const
const both = (r: NetRow, p: (typeof SHOWN)[number]) => r.parts[p].off + r.parts[p].def

function PartsTable({ rows, pid, name, onOpenPlayer }: { rows: NetRow[]; pid?: string; name: (id: string) => string; onOpenPlayer?: (id: string) => void }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Player</TableHead>
          {SHOWN.map((p) => <TableHead key={p} className="hidden text-right sm:table-cell">{FACTOR_LABEL[p].replace("Offensive rebounds", "Rebounds")}</TableHead>)}
          <TableHead className="text-right">Expected</TableHead>
          <TableHead className="text-right">Net</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={r.id} className={cn(r.trips < THIN && "italic", r.id === pid && "bg-muted/60")}>
            <TableCell className="whitespace-normal">
              <span className="mr-1 tabular-nums text-muted-foreground">{i + 1}.</span>
              <button type="button" className={cn("font-medium hover:underline", r.id === pid && "font-semibold")} onClick={() => onOpenPlayer?.(r.id)}>{name(r.id)}</button>
              <span className="block whitespace-normal text-xs text-muted-foreground">
                <span className="sm:hidden">Quality {signed(both(r, "quality"))}, making {signed(both(r, "making"))}, turnovers {signed(both(r, "turnovers"))}, rebounds {signed(both(r, "rebounds"))}</span>
                <span className="hidden sm:inline">{r.games} games, {r.trips} trips</span>
              </span>
            </TableCell>
            {SHOWN.map((p) => (
              <TableCell key={p} className="hidden text-right tabular-nums sm:table-cell" title={`Offense ${signed(r.parts[p].off)}, defense ${signed(r.parts[p].def)}`}>
                {signed(both(r, p))}
                <span className="block whitespace-nowrap text-xs text-muted-foreground">{signed(r.parts[p].off)} / {signed(r.parts[p].def)}</span>
              </TableCell>
            ))}
            <TableCell className="text-right font-semibold tabular-nums">{signed(r.expected)}</TableCell>
            <TableCell className="text-right tabular-nums">
              <span className={cn("font-semibold", r.net >= 0 ? "text-pos" : "text-neg")}>{signed(r.net)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
