import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CORNER_TEXT, MIN_GAMES, shotVolume, THIN_SHOTS, type VolumeRow } from "@/lib/shotVolume"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Scoring against efficiency (src/lib/shotVolume.ts), a scatter on the Stats page's and the Player page's Shooting tabs, after the classic
// panels: points a game across, true shooting up, one dot per player (a ring for an early read), the league lines through the middle, and
// the same numbers as a table underneath for anyone who would rather read than look. Tap a dot or a name for the player.

const W = 360
const H = 260
const L = 34 // left margin for the true shooting ticks
const B = 26 // bottom margin for the points-a-game ticks
const T = 10
const R = 12

const nice = (v: number, step: number) => Math.ceil(v / step) * step
const pct = (v: number) => `${Math.round(v * 100)}%`

export function ShotVolumeCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const v = useMemo(() => shotVolume(state), [state])
  if (v.rows.length < 3) return null
  const xMax = Math.max(4, nice(Math.max(...v.rows.map((r) => r.perGame)) * 1.08, 2))
  const yLo = Math.max(0, Math.floor((Math.min(...v.rows.map((r) => r.ts)) - 0.04) * 10) / 10)
  const yHi = Math.min(1, Math.ceil((Math.max(...v.rows.map((r) => r.ts)) + 0.04) * 10) / 10)
  const x = (n: number) => L + (n / xMax) * (W - L - R)
  const y = (n: number) => T + (1 - (n - yLo) / (yHi - yLo)) * (H - T - B)
  const xTicks = Array.from({ length: xMax / 2 + 1 }, (_, i) => i * 2)
  const yTicks: number[] = []
  for (let t = yLo; t <= yHi + 1e-9; t += 0.1) yTicks.push(Math.round(t * 10) / 10)
  const first = (r: VolumeRow) => r.name.split(" ")[0]
  // A label goes right of its dot unless that runs off the chart.
  const labelRight = (r: VolumeRow) => x(r.perGame) < W - R - 48
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Points against true shooting</CardTitle>
        <Hint className="text-sm" text={<>
          Across is points a game, up is true shooting: how efficiently those points come (points over twice the shots, a free throw counted as
          0.44 of a shot). The dashed lines are the middle of the league: {v.medianPerGame.toFixed(1)} points a game and {pct(v.leagueTs)} true
          shooting. A ring is an early read (under {THIN_SHOTS} shots); players need {MIN_GAMES} filmed games.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-2xl self-center" role="group" aria-label={`Points a game against true shooting for ${v.rows.length} players. The table below lists the same numbers.`}>
          {/* The four corners, quietly. */}
          <text x={W - R - 2} y={T + 10} textAnchor="end" className="fill-muted-foreground text-[8px]">{CORNER_TEXT["busy-good"]}</text>
          <text x={L + 4} y={T + 10} className="fill-muted-foreground text-[8px]">{CORNER_TEXT["picky-good"]}</text>
          <text x={W - R - 2} y={H - B - 5} textAnchor="end" className="fill-muted-foreground text-[8px]">{CORNER_TEXT["busy-less"]}</text>
          <text x={L + 4} y={H - B - 5} className="fill-muted-foreground text-[8px]">{CORNER_TEXT["quiet-less"]}</text>
          {/* Axes and ticks. */}
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="stroke-border" />
          <line x1={L} x2={L} y1={T} y2={H - B} className="stroke-border" />
          {xTicks.map((t) => (
            <text key={`x${t}`} x={x(t)} y={H - B + 12} textAnchor="middle" className="fill-muted-foreground text-[9px] tabular-nums">{t}</text>
          ))}
          {yTicks.map((t) => (
            <text key={`y${t}`} x={L - 5} y={y(t) + 3} textAnchor="end" className="fill-muted-foreground text-[9px] tabular-nums">{pct(t)}</text>
          ))}
          <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle" className="fill-muted-foreground text-[9px]">Points a game</text>
          <text x={9} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 9 ${(T + H - B) / 2})`} className="fill-muted-foreground text-[9px]">True shooting</text>
          {/* The league's middle. */}
          <line x1={x(v.medianPerGame)} x2={x(v.medianPerGame)} y1={T} y2={H - B} className="stroke-muted-foreground" strokeOpacity={0.5} strokeDasharray="3 3" />
          <line x1={L} x2={W - R} y1={y(v.leagueTs)} y2={y(v.leagueTs)} className="stroke-muted-foreground" strokeOpacity={0.5} strokeDasharray="3 3" />
          {/* One dot per player. */}
          {v.rows.map((r) => {
            const cx = x(r.perGame)
            const cy = y(r.ts)
            const me = r.id === highlight
            return (
              <g key={r.id} role="button" tabIndex={0} aria-label={`${r.name}: ${r.perGame.toFixed(1)} points a game, ${pct(r.ts)} true shooting`}
                onClick={() => onOpenPlayer?.(r.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpenPlayer?.(r.id)} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-ring">
                <circle cx={cx} cy={cy} r={12} fill="transparent" />
                <circle cx={cx} cy={cy} r={me ? 6 : 4.5} className={r.thin ? "fill-card stroke-primary" : "fill-primary stroke-card"} strokeWidth={r.thin ? 2 : 1.5} />
                <text x={labelRight(r) ? cx + 7 : cx - 7} y={cy + 3} textAnchor={labelRight(r) ? "start" : "end"} className={cn("fill-foreground text-[9px]", me ? "font-bold" : "font-medium", r.thin && "italic")}
                  style={{ paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3 }}>{first(r)}</text>
              </g>
            )
          })}
        </svg>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Player</TableHead>
              <TableHead className="text-right"><abbr title="Points a game" className="no-underline">Points/G</abbr></TableHead>
              <TableHead className="text-right"><abbr title="True shooting" className="no-underline">TS</abbr></TableHead>
              <TableHead className="hidden sm:table-cell">Where</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {v.rows.map((r) => (
              <TableRow key={r.id} className={cn(r.id === highlight && "bg-muted/60")}>
                <TableCell className={cn(r.thin && "italic")}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{r.name}</button>
                  <span className="block text-xs text-muted-foreground sm:hidden">{CORNER_TEXT[v.corner(r)]}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.perGame.toFixed(1)}<span className="block text-xs text-muted-foreground">{r.points} in {r.games}</span></TableCell>
                <TableCell className={cn("text-right tabular-nums font-semibold", r.ts >= v.leagueTs ? "text-pos" : "text-neg")}>{pct(r.ts)}</TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">{CORNER_TEXT[v.corner(r)]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
