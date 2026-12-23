import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { biggestMoment, safeLead, scoreMap } from "@/lib/scoreMap"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// The score map (src/lib/scoreMap.ts): a square for every score, blue where a team is likelier to win and orange where it is not, or
// deeper where the next basket is worth more. Tap a square, or pick the score from the two lists. On the Stats page's Winning tab.

const S = 20
const L = 30
const B = 30
const pct = (v: number) => `${Math.round(v * 100)}%`
const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")

export function ScoreMapCard({ state }: { state: PooleanState }) {
  const [want, setWant] = useState<number | undefined>()
  const [view, setView] = useState<"win" | "swing">("win")
  const [at, setAt] = useState<[number, number] | null>(null)
  const m = useMemo(() => scoreMap(state, want), [state, want])
  if (!m) return null
  const n = m.target
  const [us, them] = at && at[0] < n && at[1] < n ? at : [Math.round(n * 0.6), Math.round(n * 0.4)]
  const c = m.cells[us][them]
  const w = L + n * S + 4
  const h = n * S + B + 4
  const x = (v: number) => L + v * S
  const y = (v: number) => 2 + (n - 1 - v) * S
  const fill = (us: number, them: number) => {
    const k = m.cells[us][them]
    if (view === "swing") return `color-mix(in oklab, var(--team-a) ${Math.round(4 + k.swing * 86)}%, var(--card))`
    const d = Math.abs(k.win - 0.5) * 2
    return `color-mix(in oklab, ${k.win >= 0.5 ? "var(--pos)" : "var(--neg)"} ${Math.round(4 + d * 76)}%, var(--card))`
  }
  const ticks = Array.from({ length: n }, (_, i) => i).filter((i) => i % (n > 16 ? 5 : 3) === 0)
  const big = biggestMoment(m)
  const early = safeLead(m, Math.round(n * 0.3))
  const late = safeLead(m, Math.round(n * 0.6))
  const pick = (label: string, v: number, set: (v: number) => void) => (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {label}
      <select value={v} onChange={(e) => set(Number(e.target.value))} className="min-h-11 rounded-md border bg-card px-2 text-sm font-semibold text-foreground tabular-nums">
        {Array.from({ length: n }, (_, i) => <option key={i} value={i}>{i}</option>)}
      </select>
    </label>
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Score map</CardTitle>
        <Hint className="text-sm" text={<>
          Every score in a game to {n}, and what it means for even teams. Win chance is blue where our side is likelier to win and orange where it
          is not. Next basket is how far the win chance moves between us and them scoring the next 2. Worked out from how often the league scores
          on a trip, win by 2, not knowing who has the ball. The dots are scores that came up in filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={view === "win"} onClick={() => setView("win")} className={chip(view === "win")}>Win chance</button>
          <button type="button" aria-pressed={view === "swing"} onClick={() => setView("swing")} className={chip(view === "swing")}>Next basket</button>
          {m.targets.length > 1 && m.targets.map((t) => <button key={t} type="button" aria-pressed={t === n} onClick={() => setWant(t)} className={chip(t === n)}>To {t}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {pick("Us", us, (v) => setAt([v, them]))}
          {pick("Them", them, (v) => setAt([us, v]))}
          <p className="min-w-48 flex-1" aria-live="polite">
            At {us}-{them} we win <b>{pct(c.win)}</b> of the time, and the next basket is worth <b>{pct(c.swing)}</b>.
            {c.seen > 0 ? ` Filmed teams at ${us}-${them} won ${c.won} of ${c.seen}.` : " No filmed game has been here."}
          </p>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} role="img" className="mx-auto w-full max-w-md" aria-label={`${view === "win" ? "Win chance" : "What the next basket is worth"} at every score to ${n}. Ahead ${us}-${them}: ${pct(view === "win" ? c.win : c.swing)}.`}>
          {m.cells.map((row, a) => row.map((k, b) => (
            <g key={`${a}-${b}`} onClick={() => setAt([a, b])} style={{ cursor: "pointer" }}>
              <rect x={x(b) + 0.5} y={y(a) + 0.5} width={S - 1} height={S - 1} rx={2} fill={fill(a, b)} />
              {k.seen > 0 && <circle cx={x(b) + S / 2} cy={y(a) + S / 2} r={1.6 + Math.min(3, k.seen * 0.5)} fill="var(--foreground)" fillOpacity={0.75} />}
            </g>
          )))}
          <rect x={x(them)} y={y(us)} width={S} height={S} rx={3} fill="none" stroke="var(--foreground)" strokeWidth={2.5} />
          {ticks.map((t) => (
            <g key={t} fontSize={11} className="fill-muted-foreground tabular-nums">
              <text x={x(t) + S / 2} y={n * S + 15} textAnchor="middle">{t}</text>
              <text x={L - 6} y={y(t) + S / 2} dy="0.35em" textAnchor="end">{t}</text>
            </g>
          ))}
          <text x={L + (n * S) / 2} y={h - 4} fontSize={11} fontWeight={600} textAnchor="middle" className="fill-foreground">Them</text>
          <text transform={`translate(9 ${(n * S) / 2}) rotate(-90)`} fontSize={11} fontWeight={600} textAnchor="middle" className="fill-foreground">Us</text>
        </svg>
        <p>
          {view === "win"
            ? <>{early !== null && <>With them on {Math.round(n * 0.3)}, it takes a {early}-point lead to be 90% sure. </>}{late !== null && <>With them on {Math.round(n * 0.6)}, {late} is enough.</>}</>
            : <>The first basket of a game is worth {pct(m.cells[0][0].swing)}. At {big.us}-{big.them} it is worth {pct(big.swing)}, the most of any score.</>}
        </p>
      </CardContent>
    </Card>
  )
}
