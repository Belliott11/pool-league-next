import { cn } from "@/lib/utils"

/** Buttons to pick from, one or several. What is picked has an outline and bold text, never a filled color. */
export function Chips<K extends string>({ options, picked, onPick, label, full }: { options: { key: K; label: string }[]; picked: K[]; onPick: (k: K) => void; label: string; full?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((o) => {
        const on = picked.includes(o.key)
        return (
          <button key={o.key} type="button" aria-pressed={on} disabled={full && !on} onClick={() => onPick(o.key)}
            className={cn("min-h-9 rounded-md border px-3 text-sm disabled:cursor-not-allowed disabled:border-dashed", on ? "border-2 border-accent font-bold" : "text-muted-foreground")}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
