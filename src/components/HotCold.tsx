import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay, signed } from "@/lib/format"
import { hotCold, MIN_SHOTS, WINDOW } from "@/lib/hotCold"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Hot and cold (src/lib/hotCold.ts): one player's points a shot over their last ten shots, as a line round their own average, blue above
// it and orange below. On the Stats page's Shooting tab with a button a player, and on the Player page's for that player.

const W = 400
const H = 170
const L = 30
const R = 10
const T = 12
const B = 22

export function HotColdCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (pid: string) => void }) {
  const d = useMemo(() => hotCold(state), [state])
  const [pick, setPick] = useState<string | null>(null)
  const r = d.rows.find((x) => x.id === (pid ?? pick)) ?? (pid ? undefined : d.rows[0])
  if (!r) return null
  const name = playerName(state, r.id)
  const n = r.roll.length
  const hi = Math.max(r.pps * 2, ...r.roll) * 1.05
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - v / hi) * (H - T - B)
  const line = r.roll.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
  const area = `${line} L${x(n - 1)},${y(r.pps)} L${x(0)},${y(r.pps)} Z`
  const nights = r.shots.map((s, i) => ({ i: i - WINDOW + 1, date: s.date, first: !i || r.shots[i - 1].date !== s.date })).filter((s) => s.first && s.i > 0)
  const when = (s: typeof r.hot) => (s.dates[0] === s.dates[1] ? formatDateDisplay(s.dates[0]) : `${formatDateDisplay(s.dates[0])} to ${formatDateDisplay(s.dates[1])}`)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Hot and cold</CardTitle>
        <Hint className="text-sm" text={<>
          Points a shot over the last {WINDOW} shots, shot after shot: blue while they shoot better than their own average, orange while worse.
          The shaded band is how far {WINDOW} shots swing by luck alone, so only a line well outside it says much. Players need {MIN_SHOTS} shots.
          Filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {!pid && (
          <div className="flex flex-wrap gap-1.5">
            {d.rows.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === r.id} onClick={() => setPick(p.id)} className={cn("min-h-11 rounded-md border px-3 text-xs", p.id === r.id ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
                {playerName(state, p.id).split(" ")[0]} {signed(p.now - p.pps, 1)}
              </button>
            ))}
          </div>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={`${name}, points a shot over the last ${WINDOW} shots: ${r.now.toFixed(1)} now, ${r.hot.pps.toFixed(1)} at best, ${r.cold.pps.toFixed(1)} at the lowest, ${r.pps.toFixed(2)} on average.`}>
          <defs>
            <clipPath id={`hc-up-${r.id}`}><rect x={0} y={0} width={W} height={y(r.pps)} /></clipPath>
            <clipPath id={`hc-dn-${r.id}`}><rect x={0} y={y(r.pps)} width={W} height={H} /></clipPath>
          </defs>
          <rect x={L} width={W - L - R} y={y(r.pps + r.usual)} height={y(Math.max(0, r.pps - r.usual)) - y(r.pps + r.usual)} fill="var(--muted)" />
          {nights.map((s) => <line key={s.i} x1={x(s.i)} x2={x(s.i)} y1={T} y2={H - B} stroke="var(--border)" strokeDasharray="3 3" />)}
          <path d={area} fill="var(--pos)" fillOpacity={0.35} clipPath={`url(#hc-up-${r.id})`} />
          <path d={area} fill="var(--neg)" fillOpacity={0.35} clipPath={`url(#hc-dn-${r.id})`} />
          <line x1={L} x2={W - R} y1={y(r.pps)} y2={y(r.pps)} stroke="var(--foreground)" strokeOpacity={0.5} />
          <path d={line} fill="none" stroke="var(--foreground)" strokeWidth={2} strokeLinejoin="round" />
          <circle cx={x(n - 1)} cy={y(r.now)} r={4} fill="var(--foreground)" />
          {[0, 1, 2].filter((v) => v <= hi).map((v) => <text key={v} x={L - 6} y={y(v)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground">{v}</text>)}
          <text x={L} y={H - 5} fontSize={11} className="fill-muted-foreground">Shot {WINDOW}</text>
          <text x={W - R} y={H - 5} fontSize={11} textAnchor="end" className="fill-muted-foreground">Shot {r.shots.length}</text>
        </svg>
        <p>
          {name} is at <b>{r.now.toFixed(1)}</b> over the last {WINDOW} shots, against {r.pps.toFixed(2)} on average (league {d.league.toFixed(2)}).
          The best stretch was {r.hot.pps.toFixed(1)} ({r.hot.made} of {WINDOW} made, {when(r.hot)}) and the coldest {r.cold.pps.toFixed(1)} ({r.cold.made} of {WINDOW}, {when(r.cold)}).
          {!pid && onOpenPlayer && <> <button type="button" onClick={() => onOpenPlayer(r.id)} className="font-medium text-primary underline underline-offset-2">Open {name.split(" ")[0]}</button></>}
        </p>
      </CardContent>
    </Card>
  )
}
