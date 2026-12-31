import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { tugPace } from "@/lib/lastSummer"
import { playerName } from "@/lib/players"
import { tugOfWar, tugWords, tugYears } from "@/lib/tugOfWar"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Tug of war (src/lib/tugOfWar.ts) on Settle it: the lead between two players, one step a game, up for the first and down for the second.

const W = 380, H = 190, L = 30, R = 14, T = 24, B = 38
const short = (d: string) => formatDateDisplay(d).replace(/^\w+, /, "")

export function TugOfWarCard({ state, a, b }: { state: PooleanState; a: string; b: string }) {
  // Once they have met enough in two summers it opens on this one, with the last one dashed behind it (src/lib/lastSummer.ts).
  const years = useMemo(() => tugYears(state, a, b), [state, a, b])
  const [every, setEvery] = useState(false)
  const two = years.length > 1
  const [prev, now] = years.slice(-2)
  const split = two && !every
  const t = useMemo(() => tugOfWar(state, a, b, undefined, split ? now : undefined), [state, a, b, split, now])
  const last = useMemo(() => (split ? tugOfWar(state, a, b, undefined, prev) : null), [state, a, b, split, prev])
  if (!t) return null
  const first = (id: string) => playerName(state, id).split(" ")[0]
  const n = t.steps.length
  const ghost = last?.steps.map((s) => s.lead) ?? []
  const span = Math.max(n, ghost.length)
  const hi = Math.max(1, ...ghost, ...t.steps.map((s) => s.lead))
  const lo = Math.min(-1, ...ghost, ...t.steps.map((s) => s.lead))
  const x = (i: number) => L + (i / span) * (W - L - R)
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B)
  const line = [0, ...t.steps.map((s) => s.lead)].map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" L")
  const area = `M${x(0)},${y(0)} L${line} L${x(n)},${y(0)} Z`
  const nights = t.steps.flatMap((s, i) => (i && t.steps[i - 1].date !== s.date ? [i] : []))
  return (
    <Card data-panel="Tug of war">
      <CardHeader>
        <CardTitle className="font-display">Tug of war</CardTitle>
        <p className="text-sm font-medium">{last ? tugPace(first(a), first(b), t.steps.map((s) => s.lead), ghost, prev) : tugWords(t, first(a), first(b))}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {two && (
          <div className="flex flex-wrap gap-1.5">
            {[false, true].map((e) => <button key={String(e)} type="button" aria-pressed={every === e} onClick={() => setEvery(e)} className={cn("min-h-11 rounded-md border px-3 text-xs", every === e ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{e ? "All time" : `Summer ${now}`}</button>)}
          </div>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-xl" aria-label={`The lead between ${first(a)} and ${first(b)} over ${n} games, ending ${t.w[0]}-${t.w[1]}`}>
          <clipPath id="tug-up"><rect x={0} y={0} width={W} height={y(0)} /></clipPath>
          <clipPath id="tug-down"><rect x={0} y={y(0)} width={W} height={H} /></clipPath>
          {nights.map((i) => <line key={i} x1={x(i)} x2={x(i)} y1={T - 8} y2={H - B + 8} stroke="var(--border)" strokeDasharray="2 4" />)}
          <path d={area} fill="var(--team-a)" fillOpacity={0.3} clipPath="url(#tug-up)" />
          <path d={area} fill="var(--team-b)" fillOpacity={0.4} clipPath="url(#tug-down)" />
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" />
          {last && <path d={[0, ...ghost].map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke="var(--muted-foreground)" strokeWidth={2} strokeDasharray="4 4" strokeLinejoin="round" />}
          <path d={`M${line}`} fill="none" stroke="var(--foreground)" strokeWidth={2.2} strokeLinejoin="round" />
          <circle cx={x(n)} cy={y(t.steps[n - 1].lead)} r={4} fill="var(--foreground)" />
          {[...new Set([hi, 0, lo])].filter((v) => v === 0 || Math.abs(y(v) - y(0)) > 13).map((v) => <text key={v} x={L - 6} y={y(v)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground tabular-nums">{Math.abs(v)}</text>)}
          <text x={L} y={12} fontSize={12} fontWeight={700} className="fill-foreground">{first(a)} ahead</text>
          <text x={L} y={H - 18} fontSize={12} fontWeight={700} className="fill-foreground">{first(b)} ahead</text>
          <text x={L} y={H - 3} fontSize={11} className="fill-muted-foreground">{short(t.steps[0].date)}</text>
          <text x={W - R} y={H - 3} fontSize={11} textAnchor="end" className="fill-muted-foreground">{last ? `game ${span}` : short(t.steps[n - 1].date)}</text>
        </svg>
        <Hint className="text-xs" text={`${last ? `The dashed line is summer ${prev}, lined up by how many times they had met. ` : ""}Every game with the two on opposite teams, in order, filmed or not. Each one pulls the line a step toward whoever won. The dashed lines are where one night ends and the next begins.`} />
      </CardContent>
    </Card>
  )
}
