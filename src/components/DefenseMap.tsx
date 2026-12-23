import { useMemo, useState } from "react"
import { CourtMap, courtX, courtY } from "@/components/CourtMap"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { defenseMap, MIN_GUARDED } from "@/lib/defenseMap"
import { signed } from "@/lib/format"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import { LEAN, MIN_SHOTS, THIN, ZONE_TEXT, ZONES } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Where they get scored on (src/lib/defenseMap.ts): a circle per part of the court, sized by the shots this player guarded there and coloured
// by points allowed a shot against the league (blue fewer, orange more). On the Stats page's Defense tab with a name picker, and the
// Player page's Defense tab.

const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")
const EVEN = 0.05
const count = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export function DefenseMapCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const m = useMemo(() => defenseMap(state), [state])
  const [picked, setPicked] = useState<string | null>(null)
  const id = pid ?? picked ?? m.rows[0]?.id
  const row = m.rows.find((r) => r.id === id)
  if (!row) return null
  const name = playerName(state, row.id)
  const shown = ZONES.filter((z) => (row.zones[z]?.shots ?? 0) >= MIN_SHOTS)
  const most = Math.max(1, ...shown.map((z) => row.zones[z]!.shots))
  const order = [...shown].sort((a, b) => row.zones[a]!.vsLeague - row.zones[b]!.vsLeague)
  const best = order[0]
  const soft = order.at(-1)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `Where ${name} gets scored on` : "Where they get scored on"}</CardTitle>
        <Hint className="text-sm" text={<>
          Points allowed a shot on the shots a player guarded, by part of the court, against what the league allows on a guarded shot from the
          same part. Blue is fewer points, orange more, bigger is more shots. A shot two players guarded counts half to each. Numbers lean toward
          the league by {LEAN} shots, and a part shows from {MIN_SHOTS}. Players need {MIN_GUARDED} shots guarded.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {!pid && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which defender">
            {m.rows.map((r) => <button key={r.id} type="button" aria-pressed={r.id === row.id} onClick={() => setPicked(r.id)} className={chip(r.id === row.id)}>{playerName(state, r.id)}</button>)}
          </div>
        )}
        <p>
          {name} has guarded {count(row.shots)} shots and allowed {row.perShot.toFixed(2)} points on each (league {m.overall.toFixed(2)}).
          {best && row.zones[best]!.vsLeague < -EVEN && ` Toughest on ${ZONE_TEXT[best].toLowerCase()}.`}
          {soft && row.zones[soft]!.vsLeague > EVEN && ` Most open to ${ZONE_TEXT[soft].toLowerCase()}.`}
        </p>
        {shown.length === 0 ? <p className="text-muted-foreground">No part of the court has {MIN_SHOTS} guarded shots yet.</p> : (
          <>
            <CourtMap label={`Points allowed by ${name} against the league. ${shown.map((z) => `${ZONE_TEXT[z]} ${signed(row.zones[z]!.vsLeague, 2)}`).join(", ")}.`}>
              {shown.map((z) => {
                const c = row.zones[z]!
                const even = Math.abs(c.vsLeague) < EVEN
                const color = even ? "var(--muted-foreground)" : c.vsLeague < 0 ? "var(--pos)" : "var(--neg)"
                const x = courtX(m.league[z].x)
                const y = courtY(m.league[z].y)
                return (
                  <g key={z} aria-hidden>
                    <circle cx={x} cy={y} r={9 + 9 * Math.sqrt(c.shots / most)} fill={color} fillOpacity={even ? 0.15 : Math.min(0.5, 0.2 + Math.abs(c.vsLeague))} stroke={color} strokeWidth="1.5" strokeDasharray={c.shots < THIN ? "3 2" : undefined} />
                    <text x={x} y={y + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">{signed(c.vsLeague, 2)}</text>
                  </g>
                )
              })}
            </CourtMap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Where</TableHead>
                  <TableHead className="text-right">Allowed</TableHead>
                  <TableHead className="text-right">Against league</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((z) => {
                  const c = row.zones[z]!
                  const it = c.shots < THIN ? "italic" : ""
                  return (
                    <TableRow key={z}>
                      <TableCell>
                        {ZONE_TEXT[z]}
                        <span className="block text-xs text-muted-foreground">{count(c.shots)} guarded, league {m.league[z].perShot.toFixed(2)}</span>
                      </TableCell>
                      <TableCell className={`text-right tabular-nums ${it}`}>{c.perShot.toFixed(2)}</TableCell>
                      <TableCell className={cn("text-right font-medium tabular-nums", it, Math.abs(c.vsLeague) < EVEN ? "text-muted-foreground" : c.vsLeague < 0 ? "text-pos" : "text-neg")}>{signed(c.vsLeague, 2)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </>
        )}
        <p className="text-xs text-muted-foreground">Italics and dashed circles: under {THIN} shots.</p>
      </CardContent>
    </Card>
  )
}
