import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import { turnout } from "@/lib/turnout"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Who showed up (src/lib/turnout.ts): players down the side, the summer's nights along the top, each square the record that night, blue for
// a winning night and orange for a losing one. A dash is a night missed. On the Stats page's History tab.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")
const tint = (w: number, l: number) => {
  if (w === l) return "var(--muted)"
  const d = Math.abs(w - l) / (w + l)
  return `color-mix(in oklab, ${w > l ? "var(--pos)" : "var(--neg)"} ${Math.round(12 + d * 28)}%, transparent)`
}

export function TurnoutCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer?: (id: string) => void }) {
  const [year, setYear] = useState<string | undefined>()
  const t = useMemo(() => turnout(state, year), [state, year])
  if (!t || t.dates.length < 3) return null
  const every = t.rows.filter((r) => r.came === t.dates.length).map((r) => playerName(state, r.id))
  const top = Math.max(...t.there)
  const busiest = t.dates.filter((_, i) => t.there[i] === top).map((d) => formatDateDisplay(d).replace(/^\w+, /, ""))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Who showed up</CardTitle>
        <Hint className="text-sm" text={<>
          Every night of the summer and everyone's record on it. Blue is a winning night, orange a losing one, grey an even one, and a dash is a
          night missed. Most nights first. Every result counts, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {t.years.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {t.years.map((y) => <button key={y} type="button" aria-pressed={y === t.year} onClick={() => setYear(y)} className={chip(y === t.year)}>{y}</button>)}
          </div>
        )}
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Who showed up in summer ${t.year}`}>
          <table className="mx-auto border-separate border-spacing-0.5 text-xs tabular-nums">
            <thead>
              <tr className="text-muted-foreground">
                <th className="sticky left-0 z-10 bg-card" />
                {t.dates.map((d) => {
                  const [m, day] = [MONTHS[Number(d.slice(5, 7)) - 1], Number(d.slice(8, 10))]
                  return <th key={d} scope="col" className="min-w-8 pb-1 text-center font-semibold"><span className="block">{m}</span>{day}</th>
                })}
                <th scope="col" className="pl-2 text-right font-semibold">Nights</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="sticky left-0 z-10 bg-card pr-1.5 text-right font-semibold whitespace-nowrap">
                    {onOpenPlayer ? <button type="button" className="min-h-8 hover:underline" onClick={() => onOpenPlayer(r.id)}>{playerName(state, r.id)}</button> : playerName(state, r.id)}
                  </th>
                  {r.nights.map((n, i) => (
                    <td key={t.dates[i]} className={cn("h-8 min-w-8 rounded text-center", n ? "font-semibold" : "text-muted-foreground")} style={{ background: n ? tint(n.w, n.l) : undefined }}>
                      {n ? `${n.w}-${n.l}` : "-"}
                    </td>
                  ))}
                  <td className="pl-2 text-right font-semibold">{r.came}</td>
                </tr>
              ))}
              <tr className="text-muted-foreground">
                <th scope="row" className="sticky left-0 z-10 bg-card pr-1.5 text-right font-semibold">There</th>
                {t.there.map((n, i) => <td key={i} className="h-8 text-center font-semibold">{n}</td>)}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          {every.length > 0 && <>{every.length > 1 ? `${every.slice(0, -1).join(", ")} and ${every.at(-1)}` : every[0]} came to all {t.dates.length} nights. </>}
          {busiest.length > 1 ? `${busiest.slice(0, -1).join(", ")} and ${busiest.at(-1)}` : busiest[0]} had the most people, {top}{busiest.length > 1 && " each"}.
        </p>
      </CardContent>
    </Card>
  )
}
