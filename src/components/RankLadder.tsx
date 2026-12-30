import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ordinalOf } from "@/lib/ordinal"
import { playerName } from "@/lib/players"
import { LADDER, ladderSay, ladderValue, rankLadder } from "@/lib/rankLadder"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Where everyone ranks (src/lib/rankLadder.ts): a line a player down sixteen stats, first at the left. Tap a name to pick that line out. On
// the Stats page's Overview, and on the Player page's with that player picked.

const W = 360
const L = 122
const R = 16
const T = 24
const ROW = 27
const GAP = 24 // before the advanced stats
const SPLIT = LADDER.findIndex((s) => s.group === "Advanced")

export function RankLadderCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (pid: string) => void }) {
  const d = useMemo(() => rankLadder(state), [state])
  const [pick, setPick] = useState<string | null>(pid ?? null)
  if (!d || (pid && !d.rows.some((r) => r.id === pid))) return null
  const me = d.rows.find((r) => r.id === pick) ?? d.rows[0]
  const last = Math.max(...d.rows.flatMap((r) => r.places.map((x) => x ?? 1)))
  const H = T + LADDER.length * ROW + GAP
  const x = (p: number) => L + 8 + ((p - 1) / Math.max(1, last - 1)) * (W - L - R - 8)
  const y = (i: number) => T + (i + 0.5) * ROW + (i >= SPLIT ? GAP : 0)
  const name = (id: string) => playerName(state, id).split(" ")[0]
  const best = me.places.map((p, i) => ({ p, i })).filter((s): s is { p: number; i: number } => s.p !== null).sort((a, b) => a.p - b.p)
  const low = best[best.length - 1]
  const path = (places: (number | null)[]) => places.map((p, i) => (p === null ? null : `${x(p).toFixed(1)},${y(i)}`)).filter(Boolean).join(" ")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Where everyone ranks</CardTitle>
        <Hint className="text-sm" text={<>
          Each line is a player's place in sixteen stats, first at the left, so an all-round player runs straight down and a specialist zigzags.
          Ball care is fewest turnovers. The Leaderboard's numbers for {d.season}, ranked among the players shown; a missing dot is a stat they have too few games or shots for.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {d.rows.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === me.id} onClick={() => setPick(r.id)} className={cn("min-h-11 rounded-md border px-3 text-xs", r.id === me.id ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{name(r.id)}</button>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-xl" aria-label={`${playerName(state, me.id)}: ${LADDER.map((s, i) => `${s.name} ${me.places[i] === null ? "not enough games" : ordinalOf(me.places[i]!)}`).join(", ")}.`}>
          {Array.from({ length: last }, (_, i) => (
            <g key={i}>
              <line x1={x(i + 1)} x2={x(i + 1)} y1={T} y2={H} stroke="var(--border)" />
              <text x={x(i + 1)} y={14} textAnchor="middle" fontSize={11} className="fill-muted-foreground">{ordinalOf(i + 1)}</text>
            </g>
          ))}
          <text x={0} y={14} fontSize={11} className="fill-muted-foreground">Box score</text>
          <text x={0} y={T + SPLIT * ROW + 16} fontSize={11} className="fill-muted-foreground">Advanced</text>
          {d.rows.filter((r) => r.id !== me.id).map((r) => <polyline key={r.id} points={path(r.places)} fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.4} strokeWidth={1.5} />)}
          <polyline points={path(me.places)} fill="none" stroke="var(--team-a)" strokeWidth={3} strokeLinejoin="round" />
          {me.places.map((p, i) => p !== null && <circle key={i} cx={x(p)} cy={y(i)} r={5.5} fill="var(--team-a)" stroke="var(--card)" strokeWidth={2} />)}
          {LADDER.map((s, i) => <text key={s.key} x={0} y={y(i)} dy="0.35em" fontSize={13} className="fill-foreground">{s.name}</text>)}
        </svg>
        <p>
          <b>{playerName(state, me.id)}</b> averages {ordinalOf(Math.round(me.avg))} across them: {ordinalOf(best[0].p)} in {ladderSay(LADDER[best[0].i])} ({ladderValue(LADDER[best[0].i], me.values[best[0].i]!)})
          {low.p !== best[0].p && <>, down to {ordinalOf(low.p)} in {ladderSay(LADDER[low.i])} ({ladderValue(LADDER[low.i], me.values[low.i]!)})</>}.
          {!pid && onOpenPlayer && <> <button type="button" onClick={() => onOpenPlayer(me.id)} className="font-medium text-primary underline underline-offset-2">Open {name(me.id)}</button></>}
        </p>
      </CardContent>
    </Card>
  )
}
