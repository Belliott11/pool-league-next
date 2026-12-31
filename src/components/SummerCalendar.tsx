import { useMemo, useState } from "react"
import { forPlayer } from "@/lib/pronouns"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { summerCalendar, type CalNight } from "@/lib/summerCalendar"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// A player's summer as a calendar (src/lib/summerCalendar.ts), on the Player page's History tab: one tile per league night, the record that
// night and the grade on filmed nights. A night they missed is a dashed tile.

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

function Tile({ n }: { n: CalNight }) {
  const day = Number(n.date.slice(8, 10))
  if (!n.played) {
    return (
      <div className="flex h-16 w-14 flex-col items-center justify-center rounded-lg border border-dashed text-muted-foreground" aria-label={`${n.date}: missed`}>
        <span className="text-xs">{day}</span>
        <span className="text-[11px]">missed</span>
      </div>
    )
  }
  const share = n.w / Math.max(1, n.w + n.l)
  const tint = share > 0.5 ? "bg-pos/15 border-pos/40" : share < 0.5 ? "bg-neg/15 border-neg/40" : "bg-muted border-border"
  return (
    <div className={cn("flex h-16 w-14 flex-col items-center justify-center rounded-lg border", tint)} aria-label={`${n.date}: ${n.w}-${n.l}${n.grade ? `, graded ${n.grade}` : ""}`}>
      <span className="text-xs text-muted-foreground">{day}</span>
      <span className="font-display text-base font-bold leading-tight">{n.grade ?? `${n.w}-${n.l}`}</span>
      {n.grade ? <span className="text-[11px] tabular-nums text-muted-foreground">{n.w}-{n.l}</span> : null}
    </div>
  )
}

export function SummerCalendarCard({ state, pid }: { state: PooleanState; pid: string }) {
  const [year, setYear] = useState<string | undefined>()
  const cal = useMemo(() => summerCalendar(state, pid, year), [state, pid, year])
  if (!cal || cal.nights < 2) return null
  const name = playerName(state, pid)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{name}'s summer {cal.year}</CardTitle>
        <Hint className="text-sm" text={<>
          Every night the league played. Each tile is that night's record, blue for a winning night and orange for a losing one, with the night
          grade on top for filmed nights. A dashed tile is a night {forPlayer(pid, "they")} missed. Every result counts, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {cal.years.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {cal.years.map((y) => (
              <button key={y} type="button" aria-pressed={y === cal.year} onClick={() => setYear(y)}
                className={cn("min-h-11 rounded-md border px-3 text-xs", y === cal.year ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
                {y}
              </button>
            ))}
          </div>
        )}
        <p>
          Played {cal.played} of {cal.nights} nights, {cal.w}-{cal.l}.
        </p>
        {cal.months.map((m) => (
          <div key={m.month} className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">{MONTH[Number(m.month.slice(5, 7)) - 1]}</span>
            <div className="flex flex-wrap gap-1.5">
              {m.nights.map((n) => <Tile key={n.date} n={n} />)}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
