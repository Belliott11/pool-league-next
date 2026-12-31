import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay, signed } from "@/lib/format"
import { oddsPace, pace, summerBefore } from "@/lib/lastSummer"
import { beyondLuck, MIN_GAMES, oddsRace, oddsWords } from "@/lib/oddsRace"
import { playerName } from "@/lib/players"
import { forPlayer } from "@/lib/pronouns"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Wins against the odds (src/lib/oddsRace.ts): a line a player, up for wins the odds did not expect and down for losses they did not. Blue
// finished above the odds and orange below; the picked player is drawn thick. On the Stats page's Winning tab, and on the Player page's
// with that player picked.

const W = 430, H = 250, L = 30, R = 84, T = 12, B = 22
const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")

export function OddsRaceCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [year, setYear] = useState<string | undefined>()
  const race = useMemo(() => oddsRace(state, year), [state, year])
  const [picked, setPicked] = useState<string | null>(pid ?? null)
  const prev = race ? summerBefore(race.years, race.year) : null
  const before = useMemo(() => (prev ? oddsRace(state, prev) : null), [state, prev])
  if (!race || race.dates.length < 3 || race.lines.length < 3) return null
  const n = race.dates.length
  const line = race.lines.find((l) => l.id === picked) ?? race.lines[0]
  // Last summer behind this one (src/lib/lastSummer.ts), faint and dashed, lined up by night.
  const ghost = before?.lines.find((l) => l.id === line.id)?.line
  const p = pace(line.line, ghost)
  const span = Math.max(n, ghost?.length ?? 0)
  const reach = Math.max(1, ...(ghost ?? []).map(Math.abs), ...race.lines.flatMap((l) => l.line.map(Math.abs)))
  const x = (i: number) => L + (i / span) * (W - L - R)
  const y = (v: number) => T + (1 - (v + reach) / (2 * reach)) * (H - T - B)
  const path = (v: number[]) => [0, ...v].map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ")
  const first = (id: string) => playerName(state, id).split(" ")[0]
  const tone = (v: number) => (v >= 0 ? "var(--pos)" : "var(--neg)")
  const ends = race.lines.map((l) => ({ l, y: y(l.over) }))
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14)
  const low = ends.at(-1)!.y - (H - 6)
  if (low > 0) for (let i = ends.length - 1, top = H - 6; i >= 0 && ends[i].y > top; i--, top -= 14) ends[i].y = top
  const step = reach > 4 ? 2 : 1
  const ticks = Array.from({ length: Math.floor(reach / step) }, (_, i) => (i + 1) * step).flatMap((v) => [v, -v])
  const wide = Math.max(...race.lines.map((l) => Math.abs(l.over)))
  return (
    <Card data-panel="Wins against the odds">
      <CardHeader>
        <CardTitle className="font-display">Wins against the odds</CardTitle>
        <Hint className="text-sm" text={<>
          Wins added up night by night, less the wins the pre-game odds expected. Beating long odds climbs a lot, winning as the favorite climbs a
          little, and losing as the favorite drops the most. Bold is further from zero than luck alone usually gives. Players need {MIN_GAMES} games
          with a call. Every result counts, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {race.years.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {race.years.map((yy) => <button key={yy} type="button" aria-pressed={yy === race.year} onClick={() => setYear(yy)} className={chip(yy === race.year)}>{yy}</button>)}
          </div>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-xl" aria-label={`Wins against the odds, summer ${race.year}: ${race.lines.map((l) => `${playerName(state, l.id)} ${signed(l.over)}`).join(", ")}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray="3 3" />
              <text x={L - 5} y={y(t)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground tabular-nums">{signed(t, 0)}</text>
            </g>
          ))}
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" />
          <text x={L - 5} y={y(0)} dy="0.35em" textAnchor="end" fontSize={11} className="fill-muted-foreground">0</text>
          <text x={L} y={H - 4} fontSize={11} className="fill-muted-foreground">{formatDateDisplay(race.dates[0])}</text>
          <text x={W - R} y={H - 4} fontSize={11} textAnchor="end" className="fill-muted-foreground">{ghost ? `night ${span}` : formatDateDisplay(race.dates[n - 1])}</text>
          {race.lines.filter((l) => l !== line).map((l) => <path key={l.id} d={path(l.line)} fill="none" stroke={tone(l.over)} strokeOpacity={0.45} strokeWidth={1.6} strokeLinejoin="round" />)}
          {ghost && <path d={path(ghost)} fill="none" stroke={tone(line.over)} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="4 4" strokeLinejoin="round" />}
          <path d={path(line.line)} fill="none" stroke={tone(line.over)} strokeWidth={3.5} strokeLinejoin="round" />
          {ends.map(({ l, y: at }) => (
            <text key={l.id} x={x(n) + 6} y={at} dy="0.35em" fontSize={12} fontWeight={l === line ? 800 : 500} fill={l === line ? tone(l.over) : "var(--foreground)"} stroke="var(--card)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{first(l.id)} {signed(l.over)}</text>
          ))}
        </svg>
        <p aria-live="polite">
          <b>{playerName(state, line.id)}</b>: {forPlayer(line.id, oddsWords(line)).replace(/^./, (c) => c.toLowerCase())}{" "}
          {onOpenPlayer && line.id !== pid && <button type="button" className="font-medium text-primary hover:underline" onClick={() => onOpenPlayer(line.id)}>Open {first(line.id)}</button>}
        </p>
        {p && <p>{oddsPace(first(line.id), p, prev!)} The dashed line is summer {prev}.</p>}
        <ul className="flex flex-col divide-y">
          {race.lines.map((l) => (
            <li key={l.id}>
              <button type="button" aria-pressed={l === line} aria-label={`${playerName(state, l.id)}: ${l.w} wins, ${l.expected.toFixed(1)} expected, ${signed(l.over)}`} onClick={() => setPicked(l.id)} className={cn("flex min-h-11 w-full items-center gap-2 px-1 text-left", l === line && "rounded-md bg-muted/60")}>
                <span className="w-16 shrink-0 truncate font-medium sm:w-24">{first(l.id)}</span>
                <span aria-hidden className="relative block h-5 flex-1">
                  <span className="absolute -inset-y-1 left-1/2 w-px bg-muted-foreground" />
                  <span className="absolute inset-y-0 rounded-sm" style={{ width: `${(Math.abs(l.over) / wide) * 50}%`, background: tone(l.over), ...(l.over >= 0 ? { left: "50%" } : { right: "50%" }) }} />
                </span>
                <span className="w-24 shrink-0 text-right tabular-nums">
                  <span className={cn("block", beyondLuck(l) ? "font-bold" : "font-medium")}>{signed(l.over)}</span>
                  <span className="block text-xs text-muted-foreground">{l.w} won, {l.expected.toFixed(1)} due</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
