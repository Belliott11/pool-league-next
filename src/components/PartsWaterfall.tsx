import type { Parts } from "@/lib/epa"
import { forPlayer } from "@/lib/pronouns"
import { bestAndWorst, waterfall } from "@/lib/waterfall"
import { cn } from "@/lib/utils"

// Points added a game as steps (src/lib/waterfall.ts) on a player's page: each part of the game starts where the one above it ended.

const signed = (n: number) => `${n >= 0.05 ? "+" : n <= -0.05 ? "−" : ""}${Math.abs(n).toFixed(1)}`

export function PartsWaterfall({ parts, name, id }: { parts: Parts; name: string; id?: string }) {
  const steps = waterfall(parts)
  const { best, worst } = bestAndWorst(steps)
  const lo = Math.min(0, ...steps.map((s) => Math.min(s.from, s.to)))
  const hi = Math.max(0, ...steps.map((s) => Math.max(s.from, s.to)))
  const span = Math.max(0.5, hi - lo)
  const at = (v: number) => ((v - lo) / span) * 100
  return (
    <div className="flex flex-col gap-2">
      {(best || worst) && (
        <p>{best && <><b>{best.label}</b> {best.key === "passes" || best.key === "shots" || best.key === "boards" || best.key === "turnovers" ? "help" : "helps"} {name} most</>}{best && worst && ", and "}{worst && <><b>{best ? worst.label.toLowerCase() : worst.label}</b> {worst.key === "defense" ? "costs" : "cost"} {best ? forPlayer(id ?? null, "them") : name} most</>}.</p>
      )}
      <ul className="flex flex-col">
        {steps.map((s, i) => (
          <li key={s.key} className={cn("flex min-h-9 items-center gap-2", s.key === "total" && "mt-1 border-t pt-1 font-semibold")}>
            <span className="w-24 shrink-0">{s.label}</span>
            <span aria-hidden className="relative h-9 flex-1">
              <span className="absolute inset-y-0 w-px bg-muted-foreground/60" style={{ left: `${at(0)}%` }} />
              {i > 0 && s.key !== "total" && <span className="absolute top-0 h-1/2 w-px bg-border" style={{ left: `${at(s.from)}%` }} />}
              <span className="absolute top-2 h-5 rounded-sm" style={{ left: `${at(Math.min(s.from, s.to))}%`, width: `max(2px, ${(Math.abs(s.to - s.from) / span) * 100}%)`, background: s.key === "total" ? "var(--foreground)" : s.value >= 0 ? "var(--pos)" : "var(--neg)" }} />
            </span>
            <span className={cn("w-11 shrink-0 text-right font-semibold tabular-nums", s.value >= 0.05 ? "text-pos" : s.value <= -0.05 ? "text-neg" : "")}>{signed(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
