import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay, signed } from "@/lib/format"
import { DOT_STATS, MIN_GAMES, gameDots, type DotStat } from "@/lib/gameDots"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Every game as a dot (src/lib/gameDots.ts): a line per player with a dot for each filmed game, a bar at their average and a dashed line at
// the average game. On the Stats page's Trends tab, and the Player page's History tab with that player picked out.

const W = 400
const L = 78
const R = 14
const ROW = 30
const T = 8
const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")

export function GameDotsCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const [stat, setStat] = useState<DotStat>("points")
  const [at, setAt] = useState<{ id: string; game: string } | null>(null)
  const d = useMemo(() => gameDots(state, stat), [state, stat])
  const me = pid ? d.rows.find((r) => r.id === pid) : undefined
  if (d.rows.length < 3 || (pid && !me)) return null
  const every = d.rows.flatMap((r) => r.dots.map((g) => g.value))
  const lo = Math.min(0, ...every)
  const hi = Math.max(...every)
  const x = (v: number) => L + 6 + ((v - lo) / (hi - lo || 1)) * (W - L - R - 6)
  const H = T + d.rows.length * ROW + 22
  const step = hi - lo > 16 ? 10 : 5
  const ticks = Array.from({ length: Math.floor(hi / step) - Math.ceil(lo / step) + 1 }, (_, i) => (Math.ceil(lo / step) + i) * step)
  const fmt = (v: number) => (stat === "points" ? v.toFixed(1) : signed(v))
  const words = DOT_STATS.find((s) => s.key === stat)!.words
  const steady = [...d.rows].sort((a, b) => a.spread - b.spread)
  const row = me ?? null
  const hit = at && d.rows.find((r) => r.id === at.id)?.dots.find((g) => g.game === at.game)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Every game as a dot</CardTitle>
        <Hint className="text-sm" text={<>
          One dot for each filmed game, so a steady player and a streaky one with the same average look different. The bar is their average and the
          dashed line the average game. Every number is for a normal-length game. Tap a dot for the game. A hollow dot is a game stopped early. Players need {MIN_GAMES} filmed games; it
          follows the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {DOT_STATS.map((s) => <button key={s.key} type="button" aria-pressed={s.key === stat} onClick={() => { setStat(s.key); setAt(null) }} className={chip(s.key === stat)}>{s.label}</button>)}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-xl" aria-label={`${words} by game. ${d.rows.map((r) => `${playerName(state, r.id)} averages ${fmt(r.avg)}, from ${fmt(r.low)} to ${fmt(r.high)}`).join("; ")}.`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={T} y2={H - 20} stroke="var(--border)" />
              <text x={x(t)} y={H - 5} fontSize={11} textAnchor="middle" className="fill-muted-foreground tabular-nums">{t}</text>
            </g>
          ))}
          <line x1={x(d.avg)} x2={x(d.avg)} y1={T} y2={H - 20} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
          {d.rows.map((r, i) => {
            const cy = T + i * ROW + ROW / 2
            const mine = r.id === pid
            const c = pid && !mine ? "var(--muted-foreground)" : "var(--team-a)"
            return (
              <g key={r.id}>
                <text x={L - 6} y={cy} dy="0.35em" fontSize={12} textAnchor="end" fontWeight={mine ? 700 : 600} className="fill-foreground">{playerName(state, r.id)}</text>
                <line x1={x(r.low)} x2={x(r.high)} y1={cy} y2={cy} stroke={c} strokeOpacity={0.35} strokeWidth={2} />
                {r.dots.map((g) => {
                  const picked = at?.id === r.id && at.game === g.game
                  return (
                    <g key={g.game} onClick={() => setAt(picked ? null : { id: r.id, game: g.game })} style={{ cursor: "pointer" }}>
                      <circle cx={x(g.value)} cy={cy} r={12} fill="transparent" />
                      <circle cx={x(g.value)} cy={cy} r={5} fill={c} fillOpacity={g.short ? 0 : 0.65} strokeDasharray={g.short ? "2 2" : undefined} stroke={picked ? "var(--foreground)" : c} strokeWidth={picked ? 2.5 : 1.5} />
                    </g>
                  )
                })}
                <rect x={x(r.avg) - 1.5} y={cy - 10} width={3} height={20} rx={1} fill="var(--foreground)" />
              </g>
            )
          })}
        </svg>
        <p aria-live="polite">
          {hit && at
            ? <>{playerName(state, at.id)}, {formatDateDisplay(hit.date)}: {fmt(hit.value)} {words}{hit.short && ", in a game stopped early"}. <a className="font-semibold underline" href={`#/games/game/${encodeURIComponent(hit.game)}`}>Open the game</a></>
            : row
              ? <>{playerName(state, row.id)} averages {fmt(row.avg)} {words}, from {fmt(row.low)} to {fmt(row.high)} over {row.dots.filter((g) => !g.short).length} full games.</>
              : <>{playerName(state, steady[0].id)} is the steadiest here and {playerName(state, steady.at(-1)!.id)} swings the most, from {fmt(steady.at(-1)!.low)} to {fmt(steady.at(-1)!.high)}.</>}
        </p>
      </CardContent>
    </Card>
  )
}
