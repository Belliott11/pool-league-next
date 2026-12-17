import { THREE_LINE } from "@/lib/court"
import { useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Hint } from "@/components/Hint"
import { LEAN, MIN_MISSES, missMap, THIN, ZONES, type MissCell, type ValueZone } from "@/lib/missMap"
import { ZONE_TEXT } from "@/lib/valueMap"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// Where misses go (missMap.ts): a court with one circle per zone at the league's usual spot for it, showing the share of misses from there
// that went out of bounds (the deeper the orange, the more), then a table of out, kept and lost to the defense. With `pid`, that shooter's
// own misses leaned on the league's; without, the league's.

const W = 200
const H = 160
const px = (x: number) => (Math.max(8, Math.min(92, x)) / 100) * W
const py = (y: number) => H - 14 - (Math.max(0, Math.min(100, y)) / 100) * (H - 30)
const pct = (n: number) => `${Math.round(n * 100)}%`

export function MissMapCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const m = useMemo(() => missMap(state), [state])
  const row = pid ? m.rows.find((r) => r.id === pid) : undefined
  if (pid && !row) return null
  const name = pid ? playerName(state, pid) : ""
  const cellOf = (z: ValueZone): MissCell | undefined => (pid ? row!.zones[z] : m.league[z])
  const shown = ZONES.filter((z) => (cellOf(z)?.misses ?? 0) >= (pid ? MIN_MISSES : 1))
  if (shown.length === 0) return null
  const byOut = [...shown].sort((a, b) => cellOf(b)!.out - cellOf(a)!.out)
  const worst = byOut[0]
  const safest = byOut.at(-1)!
  const line = pid
    ? `Out of bounds most often from ${ZONE_TEXT[worst].toLowerCase()} (${pct(cellOf(worst)!.out)}, league ${pct(m.league[worst].out)})` +
      (safest !== worst ? `, least from ${ZONE_TEXT[safest].toLowerCase()} (${pct(cellOf(safest)!.out)}).` : ".")
    : `A miss from ${ZONE_TEXT[worst].toLowerCase()} goes out of bounds ${pct(cellOf(worst)!.out)} of the time; from ${ZONE_TEXT[safest].toLowerCase()}, ${pct(cellOf(safest)!.out)}.`
  return (
    <Card>
      <CardHeader>
        <CardTitle>{pid ? `Where ${name}'s misses go` : "Where misses go"}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Hint
          text={`What happens to a missed shot from each part of the court: out of bounds (the other team's ball), kept by the shooting team (an offensive rebound, or a block that goes out off the defense), or the defense's. Every filmed game counts, whatever the filters.${pid ? ` ${name}'s shares lean toward the league's by ${LEAN} misses; a part shows from ${MIN_MISSES} misses.` : ""}`}
        />
        <p>{line}</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-sm rounded-lg border bg-muted/40" role="img" aria-label={`Court map of the share of misses that go out of bounds. ${shown.map((z) => `${ZONE_TEXT[z]} ${pct(cellOf(z)!.out)}`).join(", ")}.`}>
          <line x1={0} x2={W} y1={py(THREE_LINE)} y2={py(THREE_LINE)} stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="5 4" />
          <circle cx={px(50)} cy={py(0)} r="5" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" />
          {shown.map((z) => {
            const c = cellOf(z)!
            const at = m.league[z]
            const thin = c.misses < THIN
            return (
              <g key={z} aria-hidden>
                <circle cx={px(at.x)} cy={py(at.y)} r="15" fill="var(--neg)" fillOpacity={0.08 + 0.6 * c.out} stroke="var(--neg)" strokeWidth="1.5" strokeDasharray={thin ? "3 2" : undefined} />
                <text x={px(at.x)} y={py(at.y) + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">{pct(c.out)}</text>
              </g>
            )
          })}
        </svg>
        <p className="text-xs text-muted-foreground">Each circle is the share of misses from there that went out of bounds.</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Where</TableHead>
              <TableHead className="text-right">Out</TableHead>
              <TableHead className="text-right">Kept</TableHead>
              <TableHead className="text-right">Defense</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((z) => {
              const c = cellOf(z)!
              const it = c.misses < THIN ? "italic" : ""
              return (
                <TableRow key={z}>
                  <TableCell>
                    {ZONE_TEXT[z]}
                    <span className="block text-xs text-muted-foreground">
                      {c.misses} {c.misses === 1 ? "miss" : "misses"}
                      {pid && `, league ${pct(m.league[z].out)} out`}
                    </span>
                  </TableCell>
                  <TableCell className={`text-right tabular-nums font-medium ${it}`}>{pct(c.out)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${it}`}>{pct(c.kept)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${it}`}>{pct(c.lost)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">Italics: under {THIN} misses. A miss with no rebounder logged counts as the defense's, as Points added does.</p>
      </CardContent>
    </Card>
  )
}
