import { cn } from "@/lib/utils"
import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { defenseLoad } from "@/lib/defenseLoad"
import { labelSpots } from "@/lib/labelSpots"
import { MIN_RANK_SHOTS } from "@/lib/playerDefense"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// Who takes on the most (src/lib/defenseLoad.ts), first on the Stats page's Defense tab in place of the classic Defensive Load table: a
// player's share of the guarding across, points saved up. The rows under it say the same numbers and open the player.

const W = 380
const H = 300
const L = 34
const B = 34
const T = 16
const R = 16
const signed = (n: number) => `${n >= 0.05 ? "+" : n <= -0.05 ? "−" : ""}${Math.abs(n).toFixed(1)}`

export function DefenseLoadCard({ state, onOpenPlayer, highlight, bare }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string; bare?: boolean }) {
  const rows = useMemo(() => defenseLoad(state), [state])
  if (rows.length < 4) return null
  const name = (id: string) => playerName(state, id)
  const wide = Math.max(0.3, ...rows.map((r) => Math.abs(r.load - 1))) * 1.25
  const tall = Math.max(1, ...rows.map((r) => Math.abs(r.saved))) * 1.25
  const x = (v: number) => L + ((v - 1 + wide) / (2 * wide)) * (W - L - R)
  const y = (v: number) => T + ((tall - v) / (2 * tall)) * (H - T - B)
  const spots = labelSpots(rows.map((r) => ({ x: x(r.load), y: y(r.saved), r: 6, text: name(r.id) })), W, H - B, 12)
  const paint = (id: string) => (id === highlight ? "var(--team-b)" : "var(--team-a)")
  const word = "fill-muted-foreground"
  const holds = [...rows].filter((r) => r.sure && r.load >= 1 && r.saved > 0).sort((a, b) => b.load * b.saved - a.load * a.saved)[0]
  const ticks = [-4, -2, 0, 2, 4].filter((v) => Math.abs(v) <= tall)
  const hint = (
    <Hint className="text-sm" text={<>
          Further right guards more, higher up saves more. Across is a player's share of the shots their team guards, where 1 is an even share
          (shots off a beaten defender left out). Up is points saved per 10 shots guarded, adjusted for who was shooting, as in Who stops whom. A
          hollow dot has guarded under {MIN_RANK_SHOTS} shots. Filmed games under the Filters.
    </>} />
  )
  const body = (
    <>
        {holds && <p><b>{name(holds.id)}</b> does {holds.load.toFixed(1)} times an even share of the guarding and still saves {holds.saved.toFixed(1)} points per 10 shots.</p>}
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Share of the guarding against points saved. ${rows.map((r) => `${name(r.id)} ${r.load.toFixed(1)} times and ${signed(r.saved)}`).join(", ")}.`}>
          <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke="var(--border)" />
          <line x1={x(1)} x2={x(1)} y1={T} y2={H - B} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
          <text x={W - R - 5} y={T + 13} fontSize={11} textAnchor="end" className={word}>Guards a lot, holds up</text>
          <text x={W - R - 5} y={H - B - 6} fontSize={11} textAnchor="end" className={word}>Guards a lot, scored on</text>
          <text x={L + 5} y={T + 13} fontSize={11} className={word}>Guards less, holds up</text>
          <text x={L + 5} y={H - B - 6} fontSize={11} className={word}>Guards less, scored on</text>
          <text x={(L + W - R) / 2} y={H - 4} fontSize={11} textAnchor="middle" className={word}>Share of the guarding</text>
          <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11} textAnchor="middle" className={word}>Points saved</text>
          <text x={x(1)} y={H - B + 13} fontSize={10} textAnchor="middle" className={word}>even</text>
          {ticks.map((v) => <text key={v} x={L - 4} y={y(v)} dy="0.35em" fontSize={10} textAnchor="end" className={word}>{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : 0}</text>)}
          {rows.map((r, i) => (
            <g key={r.id} onClick={() => onOpenPlayer?.(r.id)} style={{ cursor: onOpenPlayer ? "pointer" : undefined }}>
              <circle cx={x(r.load)} cy={y(r.saved)} r={6} fill={r.sure ? paint(r.id) : "var(--card)"} stroke={paint(r.id)} strokeWidth={2} />
              <text x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={12} fontWeight={600} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{name(r.id)}</text>
            </g>
          ))}
        </svg>
        <ul className="flex flex-col divide-y">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onOpenPlayer?.(r.id)} className={cn("flex min-h-11 w-full items-center gap-3 px-1 text-left", r.id === highlight && "rounded-md bg-muted/60")}>
                <span className="flex-1 font-medium">{name(r.id)}</span>
                <span className="text-muted-foreground tabular-nums">{r.load.toFixed(2)}x</span>
                <span className="w-24 text-right tabular-nums"><b className={r.saved >= 0.05 ? "text-pos" : r.saved <= -0.05 ? "text-neg" : ""}>{signed(r.saved)}</b> saved</span>
              </button>
            </li>
          ))}
        </ul>
      </>
  )
  if (bare) return <div className="flex flex-col gap-3 text-sm">{hint}{body}</div>
  return (
    <Card data-panel="Who takes on the most">
      <CardHeader>
        <CardTitle className="font-display">Who takes on the most</CardTitle>
        {hint}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">{body}</CardContent>
    </Card>
  )
}
