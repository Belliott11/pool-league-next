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

const signed = (n: number) => `${n >= 0.05 ? "+" : n <= -0.05 ? "−" : ""}${Math.abs(n).toFixed(1)}`

type View = "net" | "off" | "def" | "parts"
const VIEW_LABEL: Record<View, string> = { net: "Net", off: "Offense", def: "Defense", parts: "By part" }

export function NetRatingCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [view, setView] = useState<View>("net")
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
          blamed for a teammate's man in a few games. The more games, the less the starting point matters. The dot is the rating and the bar the range it is likely in (the middle 80%), so two bars that overlap a lot are too close to call. On court is the plain team
          margin with them, before taking teammates out. {MIN_GAMES}+ filmed games; italics under {THIN} trips.
          {check && <> Called from the other games, it {beats ? "beats" : "does not yet beat"} calling all {check.games} games even
          ({check.fit.toFixed(1)} against {check.even.toFixed(1)}, squared miss per trip), so read it as a lean.</>}
          {" "}By part splits each net the way What decided games splits a margin, with teammates and opponents taken out: shot quality
          (how good the shots were, for their team and against it), shot making (points beyond that), turnovers and offensive rebounds
          (each worth the league's points a shot). Under each part, offense then defense. Expected is the net without shot making, the part most like luck over a few games; it does not call held-out games better yet.
        </>} />
        <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label="Net rating view">
          {(["net", "off", "def", "parts"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cn("min-h-11 rounded-md border px-3 text-sm", view === v ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
              {VIEW_LABEL[v]}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="text-sm">
        {view === "parts" ? <PartsTable rows={fit.rows} pid={pid} name={name} onOpenPlayer={onOpenPlayer} /> : <Ranges rows={fit.rows} by={view} pid={pid} name={name} onOpenPlayer={onOpenPlayer} />}
      </CardContent>
    </Card>
  )
}

// A line a player: the rating as a dot on its likely range for Net, or as a bar from zero for one side (the fit gives a range for the net only).
function Ranges({ rows, by, pid, name, onOpenPlayer }: { rows: NetRow[]; by: "net" | "off" | "def"; pid?: string; name: (id: string) => string; onOpenPlayer?: (id: string) => void }) {
  const list = by === "net" ? rows : [...rows].sort((a, b) => b[by] - a[by])
  const reach = Math.max(0.5, ...rows.flatMap((r) => [Math.abs(r.lo), Math.abs(r.hi)]))
  const at = (v: number) => 50 + (Math.max(-reach, Math.min(reach, v)) / reach) * 50
  return (
    <ul className="flex flex-col">
      <li aria-hidden className="flex gap-2 px-1 text-xs text-muted-foreground"><span className="w-16 shrink-0 sm:w-24" /><span className="flex flex-1 justify-between"><span>Worse</span><span>Average</span><span>Better</span></span><span className="w-10 shrink-0" /></li>
      {list.map((r) => {
        const v = r[by]
        return (
          <li key={r.id}>
            <button type="button" onClick={() => onOpenPlayer?.(r.id)} className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left", r.trips < THIN && "italic", r.id === pid && "bg-muted/60")}
              aria-label={`${name(r.id)}: ${VIEW_LABEL[by].toLowerCase()} ${signed(v)} per ${PER} trips${by === "net" ? `, likely ${signed(r.lo)} to ${signed(r.hi)}` : ""}, ${r.games} games, ${r.trips} trips`}>
              <span className={cn("w-16 shrink-0 truncate font-medium sm:w-24", r.id === pid && "font-semibold")}>{name(r.id)}</span>
              <span aria-hidden className="relative h-8 flex-1">
                <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
                <span className="absolute inset-y-0 left-1/2 w-px bg-muted-foreground/60" />
                {by === "net" ? <>
                  <span className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full opacity-35" style={{ left: `${at(r.lo)}%`, width: `${at(r.hi) - at(r.lo)}%`, background: v >= 0 ? "var(--pos)" : "var(--neg)" }} />
                  <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card" style={{ left: `${at(v)}%`, background: v >= 0 ? "var(--pos)" : "var(--neg)" }} />
                </> : <span className="absolute top-1/2 h-4 -translate-y-1/2 rounded-sm" style={{ left: `${at(Math.min(0, v))}%`, width: `max(2px, ${at(Math.max(0, v)) - at(Math.min(0, v))}%)`, background: v >= 0 ? "var(--pos)" : "var(--neg)" }} />}
              </span>
              <span className={cn("w-10 shrink-0 text-right font-semibold tabular-nums", v >= 0 ? "text-pos" : "text-neg")}>{signed(v)}</span>
            </button>
          </li>
        )
      })}
    </ul>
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
                <span className="hidden sm:inline">{r.games} games, {r.trips} trips, on court {signed(r.raw)}</span>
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
