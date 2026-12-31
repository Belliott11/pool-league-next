import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { forPlayer } from "@/lib/pronouns"
import { MIN_NIGHTS, rankPaths, rankRace, rankWords } from "@/lib/rankRace"
import { poolNameOf } from "@/lib/real"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Power rankings night by night (src/lib/rankRace.ts): every line grey but one, first place at the top with the face of whoever the room
// put there that night. A dashed stretch is nights missed. On the Stats page's History tab: a look back at the last summer that voted.

const W = 380, H = 270, L = 26, R = 14, T = 20, B = 24
const short = (d: string) => formatDateDisplay(d).replace(/^\w+, /, "")

export function RankRaceCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer?: (id: string) => void }) {
  const race = useMemo(() => rankRace(), [])
  const [picked, setPicked] = useState<string | null>(null)
  if (!race) return null
  const n = race.dates.length
  const line = race.lines.find((l) => l.id === picked) ?? race.lines[0]
  const name = (id: string) => poolNameOf(state, id)
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * (W - L - R)
  const y = (p: number) => T + ((p - 1) / Math.max(1, race.deepest - 1)) * (H - T - B)
  const d = (pts: [number, number][]) => pts.map(([i, p], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ")
  const draw = (l: (typeof race.lines)[number], mine: boolean) => {
    const { on, gaps } = rankPaths(l.places)
    const s = { fill: "none", stroke: mine ? "var(--primary)" : "var(--muted-foreground)", strokeOpacity: mine ? 1 : 0.35, strokeWidth: mine ? 3.5 : 1.4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const }
    return (
      <g key={l.id}>
        {on.map((p, i) => <path key={i} d={d(p)} {...s} />)}
        {gaps.map((p, i) => <path key={`g${i}`} d={d(p)} {...s} strokeDasharray="2 6" />)}
        {l.places.map((p, i) => p !== null && <circle key={i} cx={x(i)} cy={y(p)} r={mine ? 4.5 : 2} fill={mine ? "var(--primary)" : "var(--muted-foreground)"} fillOpacity={mine ? 1 : 0.5} />)}
      </g>
    )
  }
  return (
    <Card data-panel="Power rankings, night by night">
      <CardHeader>
        <CardTitle className="font-display">Power rankings, night by night</CardTitle>
        <Hint className="text-sm" text={<>
          Where the room ranked everyone on each night of summer {race.dates[0].slice(0, 4)}, first at the top with the face of whoever got it. The
          field was a different size each night, and a dashed stretch is nights missed. Pick a name for that line. Players need {MIN_NIGHTS} ranked
          nights. The room no longer votes these.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="relative mx-auto w-full max-w-xl">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={`First each night: ${race.first.map((id, i) => `${short(race.dates[i])} ${name(id)}`).join(", ")}`}>
            {Array.from({ length: race.deepest }, (_, i) => i + 1).map((p) => (
              <g key={p}><line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="var(--border)" /><text x={L - 14} y={y(p)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground tabular-nums">{p}</text></g>
            ))}
            {race.lines.filter((l) => l !== line).map((l) => draw(l, false))}
            {draw(line, true)}
            <text x={L} y={H - 5} fontSize={11} className="fill-muted-foreground">{short(race.dates[0])}</text>
            <text x={W - R} y={H - 5} fontSize={11} textAnchor="end" className="fill-muted-foreground">{short(race.dates[n - 1])}</text>
          </svg>
          {race.first.map((id, i) => (
            <span key={race.dates[i]} aria-hidden title={`${short(race.dates[i])}: ${name(id)}`} className={cn("absolute flex -translate-x-1/2 -translate-y-1/2 rounded-full", id === line.id && "ring-2 ring-primary")} style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(1) / H) * 100}%` }}>
              <PlayerAvatar id={id} name={name(id)} className="size-5 text-[10px] sm:size-8" />
            </span>
          ))}
        </div>
        <p aria-live="polite">
          <b>{name(line.id)}</b>: {forPlayer(line.id, rankWords(line, n))}{" "}
          {onOpenPlayer && state.players.some((p) => p.id === line.id) && <button type="button" className="font-medium text-primary hover:underline" onClick={() => onOpenPlayer(line.id)}>Open {name(line.id).split(" ")[0]}</button>}
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Whose line">
          {race.lines.map((l) => <button key={l.id} type="button" aria-pressed={l === line} onClick={() => setPicked(l.id)} className={cn("min-h-11 rounded-md border px-3 text-xs", l === line ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{name(l.id)}</button>)}
        </div>
      </CardContent>
    </Card>
  )
}
