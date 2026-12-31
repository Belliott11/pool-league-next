import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { THREE_LINE } from "@/lib/court"
import { curveEnds, shotCurve, THIN, whereOf, type CurveBin } from "@/lib/shotCurve"
import type { PooleanState } from "@/lib/types"

// What a shot is worth by distance (src/lib/shotCurve.ts), on the Stats page's Shooting tab.

const W = 380, H = 240, L = 30, R = 12, T = 24, B = 34

export function ShotCurveCard({ state }: { state: PooleanState }) {
  const c = useMemo(() => shotCurve(state), [state])
  const [at, setAt] = useState<number | null>(null)
  if (!c) return null
  const end = Math.max(...c.bins.map((b) => b.to ?? b.from + 12))
  const top = Math.ceil(Math.max(...c.bins.map((b) => b.hi)) * 2) / 2
  const x = (v: number) => L + (v / end) * (W - L - R)
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const mid = (b: CurveBin) => x((b.from + (b.to ?? b.from + 12)) / 2)
  const line = (p: 2 | 3) => c.bins.filter((b) => b.points === p).map((b) => `${mid(b).toFixed(1)},${y(b.pps).toFixed(1)}`).join(" ")
  const ends = curveEnds(c)
  const pick = c.bins.find((b) => b.from === at)
  const say = (b: CurveBin) => `Shots ${whereOf(b)}: ${b.pps.toFixed(2)} points a shot, ${b.made} of ${b.shots}, likely ${b.lo.toFixed(2)} to ${b.hi.toFixed(2)}`
  const grey = "fill-muted-foreground"
  return (
    <Card data-panel="What a shot is worth by distance">
      <CardHeader>
        <CardTitle className="font-display">What a shot is worth by distance</CardTitle>
        <Hint className="text-sm" text={<>
          The league's points a shot from the rim out to the deepest 3s. The bar through each dot is where the real number likely is (the
          middle 80%), so dots whose bars overlap a lot are too close to call. A hollow dot has fewer than {THIN} shots, and the dashed line is the league's
          average shot ({c.average.toFixed(2)}). Tap a dot for its numbers. {c.shots} filmed shots under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {ends && <p>Shots {whereOf(ends.best)} are worth the most ({ends.best.pps.toFixed(2)}), and shots {whereOf(ends.least)} the least ({ends.least.pps.toFixed(2)}).</p>}
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Points a shot by distance" className="mx-auto w-full max-w-lg">
          {Array.from({ length: Math.round(top / 0.5) + 1 }, (_, i) => i * 0.5).map((v) => (
            <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" /><text x={L - 5} y={y(v)} dy="0.35em" fontSize={10} textAnchor="end" className={grey}>{v.toFixed(1)}</text></g>
          ))}
          <line x1={L} x2={W - R} y1={y(c.average)} y2={y(c.average)} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
          <line x1={x(THREE_LINE)} x2={x(THREE_LINE)} y1={T - 8} y2={H - B} stroke="var(--foreground)" strokeOpacity={0.55} />
          <text x={x(THREE_LINE)} y={T - 12} fontSize={11} textAnchor="middle" className={grey}>3-point line</text>
          <text x={L} y={H - 10} fontSize={11} className={grey}>At the rim</text>
          <text x={W - R} y={H - 10} fontSize={11} textAnchor="end" className={grey}>Deep</text>
          {([2, 3] as const).map((p) => <polyline key={p} points={line(p)} fill="none" stroke="var(--team-a)" strokeWidth={2} strokeLinejoin="round" />)}
          {c.bins.map((b) => (
            <g key={b.from} role="button" tabIndex={0} aria-label={say(b)} aria-pressed={at === b.from} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-foreground"
              onClick={() => setAt(at === b.from ? null : b.from)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAt(at === b.from ? null : b.from) } }}>
              <rect x={mid(b) - 19} y={T} width={38} height={H - T - B + 14} fill="transparent" />
              <line x1={mid(b)} x2={mid(b)} y1={y(b.lo)} y2={y(b.hi)} stroke="var(--team-a)" strokeOpacity={0.35} strokeWidth={6} strokeLinecap="round" />
              <circle cx={mid(b)} cy={y(b.pps)} r={at === b.from ? 7 : 5.5} fill={b.shots < THIN ? "var(--card)" : "var(--team-a)"} stroke={b.shots < THIN ? "var(--team-a)" : "var(--card)"} strokeWidth={2} />
              <text x={mid(b)} y={H - B + 12} fontSize={10} textAnchor="middle" className={grey}>{b.shots}</text>
            </g>
          ))}
        </svg>
        <p aria-live="polite" className="text-muted-foreground">{pick ? `${say(pick)}.` : "The small numbers are how many shots each dot has."}</p>
      </CardContent>
    </Card>
  )
}
