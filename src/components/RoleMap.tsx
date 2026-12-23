import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { labelSpots } from "@/lib/labelSpots"
import { playerName } from "@/lib/players"
import { MIN_GAMES, ROLE_LABEL, roleMap } from "@/lib/roleMap"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Scorer or creator (src/lib/roleMap.ts): shots a game across, assists a game up, bigger dots for more points, dashed lines at the league's
// middle. On the Stats page's Passing tab, and the Player page's with that player picked out.

const W = 380
const H = 300
const L = 34
const B = 34
const T = 14
const R = 14

export function RoleMapCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const m = useMemo(() => roleMap(state), [state])
  const me = pid ? m.rows.find((r) => r.id === pid) : undefined
  if (m.rows.length < 4 || (pid && !me)) return null
  const maxS = Math.max(...m.rows.map((r) => r.shots)) * 1.12
  const maxA = Math.max(0.5, ...m.rows.map((r) => r.assists)) * 1.15
  const maxP = Math.max(1, ...m.rows.map((r) => r.points))
  const x = (v: number) => L + (v / maxS) * (W - L - R)
  const y = (v: number) => T + (1 - v / maxA) * (H - T - B)
  const r = (v: number) => 4 + 8 * Math.sqrt(v / maxP)
  const dots = [...m.rows].sort((a, b) => Number(b.id === pid) - Number(a.id === pid))
  const spots = labelSpots(dots.map((d) => ({ x: x(d.shots), y: y(d.assists), r: r(d.points), text: playerName(state, d.id) })), W, H - B, 12)
  const corner = "fill-muted-foreground"
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Scorer or creator</CardTitle>
        <Hint className="text-sm" text={<>
          Shots a game across, assists a game up, and a bigger dot for more points. The dashed lines are the middle player each way, so the
          corners are the roles. A game means a normal-length game. Players need {MIN_GAMES} filmed games; filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && <p>{playerName(state, me.id)}: {me.shots.toFixed(1)} shots and {me.assists.toFixed(1)} assists a game (middle {m.midShots.toFixed(1)} and {m.midAssists.toFixed(1)}). {ROLE_LABEL[me.role]}.</p>}
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Shots and assists a game. ${m.rows.map((d) => `${playerName(state, d.id)} ${d.shots.toFixed(1)} and ${d.assists.toFixed(1)}`).join(", ")}.`}>
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--border)" />
          <line x1={L} x2={L} y1={T} y2={H - B} stroke="var(--border)" />
          <line x1={x(m.midShots)} x2={x(m.midShots)} y1={T} y2={H - B} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
          <line x1={L} x2={W - R} y1={y(m.midAssists)} y2={y(m.midAssists)} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
          <text x={W - R} y={T + 8} fontSize={11} textAnchor="end" className={corner}>{ROLE_LABEL.both}</text>
          <text x={W - R} y={H - B - 6} fontSize={11} textAnchor="end" className={corner}>{ROLE_LABEL.scorer}</text>
          <text x={L + 6} y={T + 8} fontSize={11} className={corner}>{ROLE_LABEL.creator}</text>
          <text x={L + 6} y={H - B - 6} fontSize={11} className={corner}>{ROLE_LABEL.support}</text>
          <text x={(L + W - R) / 2} y={H - 6} fontSize={11} textAnchor="middle" className={corner}>Shots a game</text>
          <text transform={`translate(11 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11} textAnchor="middle" className={corner}>Assists a game</text>
          {Array.from({ length: Math.floor(maxS / 3) + 1 }, (_, i) => i * 3).map((v) => <text key={v} x={x(v)} y={H - B + 13} fontSize={10} textAnchor="middle" className={corner}>{v}</text>)}
          {Array.from({ length: Math.floor(maxA) }, (_, i) => i + 1).map((v) => <text key={v} x={L - 5} y={y(v)} dy="0.35em" fontSize={10} textAnchor="end" className={corner}>{v}</text>)}
          {dots.map((d, i) => (
            <g key={d.id} onClick={() => onOpenPlayer?.(d.id)} style={{ cursor: onOpenPlayer ? "pointer" : undefined }}>
              <circle cx={x(d.shots)} cy={y(d.assists)} r={r(d.points)} fill={d.id === pid ? "var(--team-b)" : "var(--team-a)"} stroke="var(--card)" strokeWidth={1.2} />
              <text x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={12} fontWeight={600} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{playerName(state, d.id)}</text>
            </g>
          ))}
        </svg>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right">Shots</TableHead>
              <TableHead className="text-right">Assists</TableHead>
              <TableHead className="text-right">Points</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {m.rows.map((d) => (
              <TableRow key={d.id} className={cn(d.id === pid && "bg-muted/60")}>
                <TableCell>{playerName(state, d.id)}<span className="block text-xs text-muted-foreground">{ROLE_LABEL[d.role]}</span></TableCell>
                <TableCell className="text-right tabular-nums">{d.shots.toFixed(1)}</TableCell>
                <TableCell className="text-right tabular-nums">{d.assists.toFixed(1)}</TableCell>
                <TableCell className="text-right tabular-nums">{d.points.toFixed(1)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
