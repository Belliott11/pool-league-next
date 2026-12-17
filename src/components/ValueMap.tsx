import { THREE_LINE } from "@/lib/court"
import { useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Hint } from "@/components/Hint"
import { LEAN, MIN_SHOTS, THIN, valueMap, ZONE_TEXT, ZONES, type ValueZone } from "@/lib/valueMap"
import { playerName } from "@/lib/players"
import { signed } from "@/lib/format"
import type { PooleanState } from "@/lib/types"

// Where <name> adds value (valueMap.ts): a court with one circle per zone at the league's usual spot for it, sized by the player's shots
// there and coloured by their Points added a shot against the league's (blue better, orange worse, faint when close to even). A table with
// the same numbers sits under it for screen readers and exact values.

const W = 200
const H = 160
// Shot-map units (0..100 across, 0..100 up from the rim) to the drawing, rim at the bottom.
const px = (x: number) => (Math.max(4, Math.min(96, x)) / 100) * W
const py = (y: number) => H - 14 - (Math.max(0, Math.min(100, y)) / 100) * (H - 30)

export function ValueMapCard({ state, pid }: { state: PooleanState; pid: string }) {
  const m = useMemo(() => valueMap(state), [state])
  const row = m.rows.find((r) => r.id === pid)
  const name = playerName(state, pid)
  const shown = ZONES.filter((z) => (row?.zones[z]?.shots ?? 0) >= MIN_SHOTS)
  if (!row || shown.length === 0) return null
  const most = Math.max(...shown.map((z) => row.zones[z]!.shots))
  const best = [...shown].sort((a, b) => row.zones[b]!.vsLeague - row.zones[a]!.vsLeague)
  const top = best[0]
  const low = best.at(-1)!
  const line =
    row.zones[top]!.vsLeague > 0.05
      ? `${name} adds the most from ${ZONE_TEXT[top].toLowerCase()}, ${signed(row.zones[top]!.vsLeague, 2)} a shot over the league` +
        (low !== top && row.zones[low]!.vsLeague < -0.05 ? `, and the least from ${ZONE_TEXT[low].toLowerCase()} (${signed(row.zones[low]!.vsLeague, 2)}).` : ".")
      : `${name} is at or under the league's value from every spot with ${MIN_SHOTS} or more shots; closest from ${ZONE_TEXT[top].toLowerCase()}.`
  return (
    <Card>
      <CardHeader>
        <CardTitle>Where {name} adds value</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Hint text={`Points added a shot in each part of the court: what the shot left the trip worth, so a miss the team keeps costs less than one that goes out of bounds, against the league from the same part. Circles are sized by ${name}'s shots there and lean toward the league by ${LEAN} shots; a part shows from ${MIN_SHOTS} shots.`} />
        <p>{line}</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-sm rounded-lg border bg-muted/40" role="img" aria-label={`Court map of ${name}'s value by zone. ${shown.map((z) => `${ZONE_TEXT[z]} ${signed(row.zones[z]!.vsLeague, 2)}`).join(", ")}.`}>
          {/* The 3-point line: straight across the pool, as in the rules. */}
          <line x1={0} x2={W} y1={py(THREE_LINE)} y2={py(THREE_LINE)} stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="5 4" />
          <circle cx={px(50)} cy={py(0)} r="5" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" />
          {shown.map((z) => <Bubble key={z} z={z} at={m.league[z]} cell={row.zones[z]!} most={most} />)}
        </svg>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Where</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Shots</TableHead>
              <TableHead className="text-right">A shot</TableHead>
              <TableHead className="hidden text-right sm:table-cell">League</TableHead>
              <TableHead className="text-right">Gap</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((z) => {
              const c = row.zones[z]!
              return (
                <TableRow key={z}>
                  <TableCell>
                    {ZONE_TEXT[z]}
                    <span className="block text-xs text-muted-foreground sm:hidden">
                      {c.shots} shots, league {signed(m.league[z].perShot, 2)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{c.shots}</TableCell>
                  <TableCell className={`text-right tabular-nums ${c.shots < THIN ? "italic" : ""}`}>{signed(c.perShot, 2)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{signed(m.league[z].perShot, 2)}</TableCell>
                  <TableCell className={`text-right tabular-nums font-medium ${tone(c.vsLeague)} ${c.shots < THIN ? "italic" : ""}`}>{signed(c.vsLeague, 2)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">Italics: under {THIN} shots. Close 2s are within a few steps of the rim; left and right are the outer thirds of the court.</p>
      </CardContent>
    </Card>
  )
}

const tone = (n: number) => (Math.abs(n) < 0.05 ? "text-muted-foreground" : n > 0 ? "text-pos" : "text-neg")

function Bubble({ z, at, cell, most }: { z: ValueZone; at: { x: number; y: number }; cell: { shots: number; vsLeague: number }; most: number }) {
  const r = 9 + 11 * Math.sqrt(cell.shots / most)
  const even = Math.abs(cell.vsLeague) < 0.05
  const color = even ? "var(--muted-foreground)" : cell.vsLeague > 0 ? "var(--pos)" : "var(--neg)"
  const strength = even ? 0.15 : Math.min(0.55, 0.2 + Math.abs(cell.vsLeague))
  const x = px(at.x)
  const y = py(at.y)
  return (
    <g aria-hidden>
      <title>{ZONE_TEXT[z]}</title>
      <circle cx={x} cy={y} r={r} fill={color} fillOpacity={strength} stroke={color} strokeWidth="1.5" strokeDasharray={cell.shots < THIN ? "3 2" : undefined} />
      <text x={x} y={y + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">{signed(cell.vsLeague, 2)}</text>
    </g>
  )
}
