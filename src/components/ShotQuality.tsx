import { useMemo, useState } from "react"
import { forPlayer } from "@/lib/pronouns"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ShotQualityMap } from "@/components/ShotQualityMap"
import { CLOSE, LEAN, MIN_HALF, MIN_SHOTS, shotQuality, THIN } from "@/lib/shotQuality"
import { signed } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Shot choice and shot making (src/lib/shotQuality.ts), on the Stats page's and the Player page's Shooting tabs after Scoring when guarded.
// Ranked by the two together; the Player page picks out its player with a line.

const tone = (n: number) => (n >= 0 ? "text-pos" : "text-neg")

export function ShotQualityCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const q = useMemo(() => shotQuality(state), [state])
  const [view, setView] = useState<"season" | "nights">("season")
  if (q.rows.length < 3) return null
  const trend = q.rows.filter((r) => r.early && r.late).sort((a, b) => b.late!.xpps - b.early!.xpps - (a.late!.xpps - a.early!.xpps))
  const me = highlight ? q.rows.find((r) => r.id === highlight) : undefined
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Shot choice and shot making</CardTitle>
        <Hint className="text-sm" text={<>
          Points a game from the shots a player picks, and from making them. Every 2 and 3 is worth what the league scores on that kind of
          shot: a 2 or a 3, close to the rim (a dunk or within {CLOSE} on the shot map) or not, and open, medium or heavily guarded. Shot choice
          is those expected points against as many of the league's average shot ({q.league.pps.toFixed(2)} points); shot making is what they
          scored against the expected points. Together they are points over average on 2s and 3s. Each kind of shot leans on its wider family
          by {LEAN} shots. Right on the chart is better shots and up is making more of them; players need {MIN_SHOTS} shots, and italics and hollow dots mean fewer than {THIN}.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex gap-2" role="group" aria-label="View">
          {(["season", "nights"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={cn("min-h-11 rounded-md border px-3 text-sm", view === v ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
              {v === "season" ? "Season" : "By night"}
            </button>
          ))}
        </div>
        {view === "nights" ? <NightsView rows={trend} highlight={highlight} onOpenPlayer={onOpenPlayer} /> : <>
        {me && (
          <p>
            <span className="font-semibold">{me.name}</span>'s shots are worth {me.xpps.toFixed(2)} a shot to an average shooter, and {forPlayer(me.id, "they score")}{" "}
            {me.pps.toFixed(2)}: <span className={cn("font-semibold", tone(me.choice))}>{signed(me.choice)}</span> a game from shot choice,{" "}
            <span className={cn("font-semibold", tone(me.making))}>{signed(me.making)}</span> from making them.
          </p>
        )}
        <ShotQualityMap rows={q.rows} highlight={highlight} onOpenPlayer={onOpenPlayer} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right">Choice</TableHead>
              <TableHead className="text-right">Making</TableHead>
              <TableHead className="text-right">Both</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell className={cn(r.thin && "italic")}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                  <span className="block text-xs text-muted-foreground">{r.shots} shots</span>
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(r.choice))}>
                  {signed(r.choice)}<span className="block text-xs text-muted-foreground">{r.xpps.toFixed(2)} a shot</span>
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(r.making))}>
                  {signed(r.making)}<span className="block text-xs text-muted-foreground">{r.pps.toFixed(2)} a shot</span>
                </TableCell>
                <TableCell className="text-right tabular-nums font-semibold">{signed(r.choice + r.making)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </>}
      </CardContent>
    </Card>
  )
}

// Shot choice by night: each player's first half of filmed nights against the second, the expected points a shot of the shots they took.
function NightsView({ rows, highlight, onOpenPlayer }: { rows: ReturnType<typeof shotQuality>["rows"]; highlight?: string; onOpenPlayer?: (id: string) => void }) {
  const me = highlight ? rows.find((r) => r.id === highlight) : undefined
  return (
    <>
      <Hint className="text-sm" text={<>
        Are they taking better shots lately? Each player's filmed nights split in two, earlier against later (the middle night of an odd
        count in neither), and what an average shooter would score on the shots they took in each. Up means better looks. Each half needs{" "}
        {MIN_HALF} shots.
      </>} />
      {rows.length === 0 && <p className="text-muted-foreground">Needs two filmed nights with {MIN_HALF}+ shots each for someone. It fills in as nights are added.</p>}
      {me && me.early && me.late && (
        <p>
          <span className="font-semibold">{me.name}</span>'s shots were worth {me.early.xpps.toFixed(2)} a shot in {forPlayer(me.id, "their")} earlier nights and{" "}
          {me.late.xpps.toFixed(2)} lately: <span className={cn("font-semibold", tone(me.late.xpps - me.early.xpps))}>{signed(me.late.xpps - me.early.xpps, 2)}</span>.
        </p>
      )}
      {rows.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right">Earlier</TableHead>
              <TableHead className="text-right">Later</TableHead>
              <TableHead className="text-right">Change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.early!.xpps.toFixed(2)}<span className="block text-xs text-muted-foreground">{r.early!.nights} {r.early!.nights === 1 ? "night" : "nights"}, {r.early!.shots} shots</span></TableCell>
                <TableCell className="text-right tabular-nums">{r.late!.xpps.toFixed(2)}<span className="block text-xs text-muted-foreground">{r.late!.nights} {r.late!.nights === 1 ? "night" : "nights"}, {r.late!.shots} shots</span></TableCell>
                <TableCell className={cn("text-right tabular-nums font-semibold", tone(r.late!.xpps - r.early!.xpps))}>{signed(r.late!.xpps - r.early!.xpps, 2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  )
}
