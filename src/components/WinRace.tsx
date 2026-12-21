import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { MIN_GAMES, nightsInFront, winRace } from "@/lib/winRace"
import { formatDateDisplay } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// The summer race (src/lib/winRace.ts): every player's wins added up night by night, the top five in colour with their names at the end
// and everyone else in grey. "Over .500" swaps wins for wins less losses. On the Stats page's History tab, and the Player page's History
// tab with that player drawn in the Team A colour.

const W = 430
const H = 240
const L = 28
const R = 74
const T = 10
const B = 22
const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"]
const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")

export function WinRaceCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const [year, setYear] = useState<string | undefined>()
  const [by, setBy] = useState<"wins" | "net">("wins")
  const race = useMemo(() => winRace(state, year), [state, year])
  if (!race || race.dates.length < 3 || race.lines.length < 3) return null
  const n = race.dates.length
  const vals = race.lines.flatMap((l) => l[by])
  const lo = Math.min(0, ...vals)
  const hi = Math.max(1, ...vals)
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const ranked = [...race.lines].sort((a, b) => b[by][n - 1] - a[by][n - 1] || b.w - a.w)
  const top = new Map(ranked.slice(0, 5).map((l, i) => [l.id, COLORS[i]]))
  if (pid && race.lines.some((l) => l.id === pid)) top.set(pid, "var(--team-a)")
  const path = (v: number[]) => v.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ")
  // End labels, nudged apart so they never overlap (13 px a line).
  const ends = [...top.keys()].map((id) => ({ id, y: y(race.lines.find((l) => l.id === id)![by][n - 1]) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13)
  const front = nightsInFront(race, by)
  const leader = ranked[0]
  const ticks = by === "wins" ? [0, Math.round(hi / 2), hi] : [lo, 0, hi]
  const me = pid ? race.lines.find((l) => l.id === pid) : undefined
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">The summer race</CardTitle>
        <Hint className="text-sm" text={<>
          Wins added up night by night through the summer, the five ahead at the end in colour. Over .500 is wins less losses, which does not
          reward showing up the way a wins total does. Players need {MIN_GAMES} games. Every result counts, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {race.years.length > 1 && race.years.map((yy) => (
            <button key={yy} type="button" aria-pressed={yy === race.year} onClick={() => setYear(yy)} className={chip(yy === race.year)}>{yy}</button>
          ))}
          <button type="button" aria-pressed={by === "wins"} onClick={() => setBy("wins")} className={chip(by === "wins")}>Wins</button>
          <button type="button" aria-pressed={by === "net"} onClick={() => setBy("net")} className={chip(by === "net")}>Over .500</button>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={`Summer ${race.year}: ${ranked.slice(0, 5).map((l) => `${playerName(state, l.id)} ${l[by][n - 1]}`).join(", ")}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t === 0 && by === "net" ? undefined : "3 3"} />
              <text x={L - 5} y={y(t)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground tabular-nums">{t}</text>
            </g>
          ))}
          <text x={L} y={H - 4} fontSize={11} className="fill-muted-foreground">{formatDateDisplay(race.dates[0])}</text>
          <text x={W - R} y={H - 4} fontSize={11} textAnchor="end" className="fill-muted-foreground">{formatDateDisplay(race.dates[n - 1])}</text>
          {race.lines.filter((l) => !top.has(l.id)).map((l) => <path key={l.id} d={path(l[by])} fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.3} strokeWidth={1.2} />)}
          {[...top].reverse().map(([id, c]) => <path key={id} d={path(race.lines.find((l) => l.id === id)![by])} fill="none" stroke={c} strokeWidth={id === pid ? 3 : 2.2} strokeLinejoin="round" />)}
          {ends.map((e) => (
            <text key={e.id} x={W - R + 5} y={e.y} dy="0.35em" fontSize={12} fontWeight={600} fill={top.get(e.id)}>
              {playerName(state, e.id).split(" ")[0]} {race.lines.find((l) => l.id === e.id)![by][n - 1]}
            </text>
          ))}
        </svg>
        <p>
          {me
            ? <>{playerName(state, me.id)} went {me.w}-{me.l} over {n} nights and led the race on {front.get(me.id) ?? 0} of them.</>
            : <>{playerName(state, leader.id)} finished ahead at {leader[by][n - 1]} and led after {front.get(leader.id) ?? 0} of {n} nights.</>}
        </p>
      </CardContent>
    </Card>
  )
}
