import { useState, type ReactNode } from "react"
import { splitFew } from "@/lib/fewShots"
import { signed } from "@/lib/format"
import { cn } from "@/lib/utils"

// Two numbers a player on one shared scale, joined by a line (asked 2026-12-31, in place of three tables): a grey dot for the first and a
// blue one for the second, the change at the right and anything smaller underneath. The league's own row comes first.

export interface DumbbellRow { id: string | null; name: string; from: number | null; to: number | null; thin?: boolean; note?: ReactNode; label: string } // from or to null: too few shots

export function Dumbbell({ rows, from, to, highlight, onOpenPlayer }: { rows: DumbbellRow[]; from: string; to: string; highlight?: string; onOpenPlayer?: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const { full, few } = splitFew(rows, highlight) // players short on one side fold into one line (asked 2026-12-31)
  const top = Math.ceil(Math.max(1, ...rows.flatMap((r) => [r.from ?? 0, r.to ?? 0])) * 4) / 4
  const at = (v: number) => 3 + (v / top) * 94
  const ticks = Array.from({ length: Math.floor(top / 0.5) + 1 }, (_, i) => i * 0.5)
  const dot = "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
  return (
    <div className="flex flex-col">
      <p className="flex flex-wrap gap-x-4 gap-y-1 pb-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full bg-muted-foreground" />{from}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full bg-[var(--team-a)]" />{to}</span>
        <span>points a shot</span>
      </p>
      <div aria-hidden className="flex gap-2 px-1 text-xs text-muted-foreground">
        <span className="w-16 shrink-0 sm:w-24" />
        <span className="relative h-4 flex-1">{ticks.map((t) => <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${at(t)}%` }}>{t.toFixed(1)}</span>)}</span>
        <span className="w-20 shrink-0 text-right">Change</span>
      </div>
      <ul className="flex flex-col">
        {(all ? [...full, ...few] : full).map((r) => {
          const both = r.from !== null && r.to !== null
          const ring = r.thin ? "bg-card" : "border-card"
          return (
            <li key={r.id ?? "league"} className={cn("border-t py-1", r.id !== null && r.id === highlight && "rounded-md bg-muted/60")}>
              <button type="button" disabled={!r.id || !onOpenPlayer} onClick={() => onOpenPlayer?.(r.id!)} aria-label={r.label} className={cn("flex min-h-11 w-full items-center gap-2 px-1 text-left", r.thin && "italic")}>
                <span className={cn("w-16 shrink-0 truncate font-medium sm:w-24", !r.id && "text-muted-foreground")}>{r.name}</span>
                <span aria-hidden className="relative h-8 flex-1">
                  {ticks.map((t) => <span key={t} className="absolute inset-y-0 w-px bg-border" style={{ left: `${at(t)}%` }} />)}
                  {both && <span className="absolute top-1/2 h-1 -translate-y-1/2 bg-muted-foreground/40" style={{ left: `${at(Math.min(r.from!, r.to!))}%`, width: `${Math.abs(at(r.to!) - at(r.from!))}%` }} />}
                  {r.from !== null && <span className={cn(dot, ring, r.thin ? "border-muted-foreground" : "bg-muted-foreground")} style={{ left: `${at(r.from)}%` }} />}
                  {r.to !== null && <span className={cn(dot, ring, r.thin ? "border-[var(--team-a)]" : "bg-[var(--team-a)]")} style={{ left: `${at(r.to)}%` }} />}
                </span>
                <span className="w-20 shrink-0 text-right tabular-nums">
                  <span className="block font-semibold">{both ? signed(r.to! - r.from!, 2) : "too few"}</span>
                  <span className="block text-xs text-muted-foreground">{both ? `${r.from!.toFixed(2)} to ${r.to!.toFixed(2)}` : (r.from ?? r.to)?.toFixed(2)}</span>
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
