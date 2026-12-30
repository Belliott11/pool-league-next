import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import { MIN_GAMES, resultStrip, type StripRow } from "@/lib/resultStrip"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Every result (src/lib/resultStrip.ts): a row a player, a mark up for a win and down for a loss, every game in order. On the Stats page's
// History tab, and on the Player page's for that player with their runs in words.

const runWords = (n: number) => (n > 0 ? `${n} won in a row` : `${-n} lost in a row`)

function Strip({ r, most }: { r: StripRow; most: number }) {
  return (
    <svg viewBox={`0 0 ${most * 6} 28`} preserveAspectRatio="none" className="h-7 w-full" aria-hidden>
      <line x1={0} x2={r.games.length * 6} y1={14} y2={14} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {r.games.map((g, i) => {
        const run = (x: StripRow["best"]) => !!x && i >= x.from && i < x.from + x.n
        const long = g.won ? run(r.best) : run(r.worst)
        return <rect key={i} x={i * 6 + 1} width={4} y={g.won ? 2 : 15} height={11} fill={g.won ? "var(--pos)" : "var(--neg)"} fillOpacity={long ? 1 : 0.5} />
      })}
    </svg>
  )
}

export function ResultStripCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (pid: string) => void }) {
  const all = useMemo(() => resultStrip(state), [state])
  const rows = pid ? all.filter((r) => r.id === pid) : all
  if (!rows.length || (!pid && rows.length < 3)) return null
  const most = Math.max(...rows.map((r) => r.games.length))
  const hot = [...rows].sort((a, b) => (b.best?.n ?? 0) - (a.best?.n ?? 0))[0]
  const cold = [...rows].sort((a, b) => (b.worst?.n ?? 0) - (a.worst?.n ?? 0))[0]
  const span = (x: NonNullable<StripRow["best"]>) => (x.start === x.end ? formatDateDisplay(x.start) : `${formatDateDisplay(x.start)} to ${formatDateDisplay(x.end)}`)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Every result</CardTitle>
        <Hint className="text-sm" text={<>
          Every game in order: a mark up is a win, a mark down a loss, and each player's longest run each way is in full color. Players need {MIN_GAMES} games.
          Every result counts, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <ul className="flex flex-col gap-1">
          {rows.map((r) => {
            const label = `${playerName(state, r.id)}, ${r.w}-${r.l}, longest run ${r.best?.n ?? 0} won and ${r.worst?.n ?? 0} lost, now ${runWords(r.now)}`
            const body = (
              <>
                {!pid && <span className="w-16 shrink-0 truncate text-left text-xs font-semibold">{playerName(state, r.id)}</span>}
                <span className="min-w-0 flex-1"><Strip r={r} most={most} /></span>
                <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{r.w}-{r.l}</span>
              </>
            )
            const cls = cn("flex min-h-11 w-full items-center gap-2")
            return <li key={r.id}>{!pid && onOpenPlayer ? <button type="button" aria-label={label} onClick={() => onOpenPlayer(r.id)} className={cls}>{body}</button> : <div role="img" aria-label={label} className={cls}>{body}</div>}</li>
          })}
        </ul>
        <p>
          {pid
            ? <>{playerName(state, pid)}'s longest runs: {rows[0].best ? `${rows[0].best.n} won (${span(rows[0].best)})` : "no wins yet"} and {rows[0].worst ? `${rows[0].worst.n} lost (${span(rows[0].worst)})` : "no losses yet"}. Right now, {runWords(rows[0].now)}.</>
            : <>{playerName(state, hot.id)} has the longest winning run, {hot.best!.n} ({span(hot.best!)}), and {playerName(state, cold.id)} the longest losing one, {cold.worst!.n} ({span(cold.worst!)}).</>}
        </p>
      </CardContent>
    </Card>
  )
}
