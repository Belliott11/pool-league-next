import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ordinalOf } from "@/lib/ordinal"
import { playerName } from "@/lib/players"
import { formatStat, STATS } from "@/lib/rankBoard"
import { LADDER, rankLadder } from "@/lib/rankLadder"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Where everyone ranks (src/lib/rankLadder.ts): a line a player across eight stats, first at the top. Tap a name to pick that line out. On
// the Stats page's Overview, and on the Player page's with that player picked.

const W = 430
const L = 58
const R = 12
const T = 14
const ROW = 26

export function RankLadderCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (pid: string) => void }) {
  const d = useMemo(() => rankLadder(state), [state])
  const [pick, setPick] = useState<string | null>(pid ?? null)
  if (!d || (pid && !d.rows.some((r) => r.id === pid))) return null
  const me = d.rows.find((r) => r.id === pick) ?? d.rows[0]
  const last = Math.max(...d.rows.flatMap((r) => r.places.map((x) => x ?? 1)))
  const H = T + last * ROW + 34
  const x = (i: number) => L + (i / (LADDER.length - 1)) * (W - L - R - 12)
  const y = (p: number) => T + (p - 0.5) * ROW
  const name = (id: string) => playerName(state, id).split(" ")[0]
  const best = me.places.map((p, i) => ({ p, i })).filter((s): s is { p: number; i: number } => s.p !== null).sort((a, b) => a.p - b.p)
  const low = best[best.length - 1]
  const path = (places: (number | null)[]) => places.map((p, i) => (p === null ? null : `${x(i).toFixed(1)},${y(p)}`)).filter(Boolean).join(" ")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Where everyone ranks</CardTitle>
        <Hint className="text-sm" text={<>
          Each line is a player's place in eight stats, first at the top, so an all-round player runs flat and a specialist zigzags. Ball care is
          fewest turnovers. The Leaderboard's numbers for {d.season}, ranked among the players shown; a missing dot is a stat they have too few games or shots for.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {d.rows.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === me.id} onClick={() => setPick(r.id)} className={cn("min-h-11 rounded-md border px-3 text-xs", r.id === me.id ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{name(r.id)}</button>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={`${playerName(state, me.id)}: ${LADDER.map((s, i) => `${s.name} ${me.places[i] === null ? "not enough games" : ordinalOf(me.places[i]!)}`).join(", ")}.`}>
          {Array.from({ length: last }, (_, i) => (
            <g key={i}>
              <line x1={L - 14} x2={W - R} y1={y(i + 1)} y2={y(i + 1)} stroke="var(--border)" />
              <text x={L - 22} y={y(i + 1)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground">{ordinalOf(i + 1)}</text>
            </g>
          ))}
          {d.rows.filter((r) => r.id !== me.id).map((r) => <polyline key={r.id} points={path(r.places)} fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.45} strokeWidth={1.5} />)}
          <polyline points={path(me.places)} fill="none" stroke="var(--team-a)" strokeWidth={3} strokeLinejoin="round" />
          {me.places.map((p, i) => p !== null && <circle key={i} cx={x(i)} cy={y(p)} r={5} fill="var(--team-a)" stroke="var(--card)" strokeWidth={2} />)}
          {LADDER.map((s, i) => <text key={s.key} x={x(i)} y={H - (i % 2 ? 4 : 18)} fontSize={11} textAnchor="middle" className="fill-foreground">{s.name}</text>)}
        </svg>
        <p>
          <b>{playerName(state, me.id)}</b> averages {ordinalOf(Math.round(me.avg))} across them: {ordinalOf(best[0].p)} in {LADDER[best[0].i].name.toLowerCase()} ({formatStat(STATS.find((s) => s.key === LADDER[best[0].i].key)!, me.values[best[0].i]!)})
          {low.p !== best[0].p && <>, down to {ordinalOf(low.p)} in {LADDER[low.i].name.toLowerCase()} ({formatStat(STATS.find((s) => s.key === LADDER[low.i].key)!, me.values[low.i]!)})</>}.
          {!pid && onOpenPlayer && <> <button type="button" onClick={() => onOpenPlayer(me.id)} className="font-medium text-primary underline underline-offset-2">Open {name(me.id)}</button></>}
        </p>
      </CardContent>
    </Card>
  )
}
