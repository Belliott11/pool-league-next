import { useState, type ReactNode } from "react"
import { dumbbellScale, type DumbbellKind } from "@/lib/dumbbellScale"
import { splitFew } from "@/lib/fewShots"
import { cn } from "@/lib/utils"

// Two numbers a player on one shared scale, joined by a line (asked 2026-12-31, in place of three tables): a grey dot for the first and a
// blue one for the second, the change at the right and anything smaller underneath. The league's own row comes first.

export interface DumbbellRow { id: string | null; name: string; from: number | null; to: number | null; thin?: boolean; note?: ReactNode; label: string; right?: string; under?: string } // from or to null: too few shots. right and under: other words than the change and the two numbers

export function Dumbbell({ rows, from, to, kind = "points", unit = "points a shot", last = "Change", wide, highlight, onOpenPlayer }: { rows: DumbbellRow[]; from: string; to: string; kind?: DumbbellKind; unit?: string; last?: string; wide?: boolean; highlight?: string; onOpenPlayer?: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const { full, few } = splitFew(rows, highlight) // players short on one side fold into one line (asked 2026-12-31)
  const { at, ticks, tick, value, change } = dumbbellScale(kind, rows.flatMap((r) => [r.from, r.to]))
  const nameWidth = wide ? "w-24 sm:w-32" : "w-16 sm:w-24"
  const dot = "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
  return (
    <div className="flex flex-col">
      <p className="flex flex-wrap gap-x-4 gap-y-1 pb-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full bg-muted-foreground" />{from}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full bg-[var(--team-a)]" />{to}</span>
        {unit && <span>{unit}</span>}
      </p>
      <div aria-hidden className="flex gap-2 px-1 text-xs text-muted-foreground">
        <span className={cn("shrink-0", nameWidth)} />
        <span className="relative h-4 flex-1">{ticks.map((t) => <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${at(t)}%` }}>{tick(t)}</span>)}</span>
        <span className="w-20 shrink-0 text-right">{last}</span>
      </div>
      <ul className="flex flex-col">
        {(all ? [...full, ...few] : full).map((r) => {
          const both = r.from !== null && r.to !== null
          const ring = r.thin ? "bg-card" : "border-card"
          return (
            <li key={r.id ?? r.name} className={cn("border-t py-1", r.id !== null && r.id === highlight && "rounded-md bg-muted/60")}>
              <button type="button" disabled={!r.id || !onOpenPlayer} onClick={() => onOpenPlayer?.(r.id!)} aria-label={r.label} className={cn("flex min-h-11 w-full items-center gap-2 px-1 text-left", r.thin && "italic")}>
                <span className={cn("shrink-0 font-medium", nameWidth, wide ? "leading-tight whitespace-pre-line" : "truncate", !r.id && !wide && "text-muted-foreground")}>{r.name}</span>
                <span aria-hidden className="relative h-8 flex-1">
                  {ticks.map((t) => <span key={t} className="absolute inset-y-0 w-px bg-border" style={{ left: `${at(t)}%`, ...(kind === "signed" && t === 0 ? { background: "var(--muted-foreground)" } : null) }} />)}
                  {both && <span className="absolute top-1/2 h-1 -translate-y-1/2 bg-muted-foreground/40" style={{ left: `${at(Math.min(r.from!, r.to!))}%`, width: `${Math.abs(at(r.to!) - at(r.from!))}%` }} />}
                  {r.from !== null && <span className={cn(dot, ring, r.thin ? "border-muted-foreground" : "bg-muted-foreground")} style={{ left: `${at(r.from)}%` }} />}
                  {r.to !== null && <span className={cn(dot, ring, r.thin ? "border-[var(--team-a)]" : "bg-[var(--team-a)]")} style={{ left: `${at(r.to)}%` }} />}
                </span>
                <span className="w-20 shrink-0 text-right tabular-nums">
                  <span className="block font-semibold">{r.right ?? (both ? change(r.to! - r.from!) : "too few")}</span>
                  <span className="block text-xs text-muted-foreground">{r.under ?? (both ? `${value(r.from!)} to ${value(r.to!)}` : r.from !== null || r.to !== null ? value((r.from ?? r.to)!) : "")}</span>
                </span>
              </button>
              {r.note && <p className="px-1 pb-1 text-xs text-muted-foreground sm:pl-28">{r.note}</p>}
            </li>
          )
        })}
      </ul>
      {few.length > 0 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-11 border-t px-1 text-left text-xs text-muted-foreground">
          {all ? "Hide the players with too few shots" : <>Too few shots: {few.map((r) => r.name).join(", ")}. <span className="font-semibold text-foreground underline">Show</span></>}
        </button>
      )}
    </div>
  )
}
