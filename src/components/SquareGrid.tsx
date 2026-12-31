import { cn } from "@/lib/utils"

// A grid of squares, a row a player: blue is better, orange worse, paler the closer to even, and (where `size` is given) bigger for more of
// it. Tap a square to pick it. Used by Shot types, Shot distance and Against the league average.

export interface Square { key: string; text: string; tone: number; size?: number; plain?: boolean; label: string } // tone -1..1, size 0..1; plain: no color (the league's own row)
export interface SquareRow { id: string | null; name: string; cells: (Square | null)[] }

// Black or white, whichever has more contrast with the color under it (0.179 is the brightness where they are equal). An older browser that
// cannot work it out keeps the page's own text color.
const readsOn = (paint: string) => {
  const c = (white: number) => `clamp(0, (0.179 - y) * 10000, ${white})`
  return `color(from ${paint} xyz-d65 ${c(0.9505)} ${c(1)} ${c(1.089)})`
}

export function SquareGrid({ heads, rows, on, onPick, onOpenPlayer, highlight }: {
  heads: { key: string; text: string; title: string }[]
  rows: SquareRow[]
  on?: { id: string | null; key: string }
  onPick?: (id: string | null, key: string) => void
  onOpenPlayer?: (id: string) => void
  highlight?: string
}) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-y-1">
      <thead>
        <tr>
          <th className="w-16 text-left text-xs font-medium text-muted-foreground sm:w-24">Player</th>
          {heads.map((h) => <th key={h.key} title={h.title} className="text-center align-bottom text-xs font-medium text-muted-foreground">{h.text}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id ?? "league"} className={cn(r.id !== null && r.id === highlight && "bg-muted/60")}>
            <th scope="row" className="truncate text-left font-medium">
              {r.id ? <button type="button" className="min-h-11 hover:underline" onClick={() => onOpenPlayer?.(r.id!)}>{r.name}</button> : r.name}
            </th>
            {r.cells.map((c, i) => {
              if (!c) return <td key={heads[i].key} className="h-12 p-0" />
              const picked = on?.id === r.id && on.key === c.key
              const side = c.size === undefined ? 44 : 24 + 22 * Math.sqrt(c.size) // the smallest still holds its number
              const paint = c.plain ? "var(--muted)" : `color-mix(in oklab, var(${c.tone >= 0 ? "--pos" : "--neg"}) ${Math.round(Math.min(1, Math.abs(c.tone)) * 90 + 10)}%, var(--card))`
              const inner = <>
                <span aria-hidden className={cn("absolute rounded-md", picked && "ring-2 ring-foreground", c.plain && "border border-border")} style={{ width: side, height: c.size === undefined ? 36 : side, background: paint }} />
                <span aria-hidden className="relative text-xs font-semibold tabular-nums" style={{ color: readsOn(paint) }}>{c.text}</span>
              </>
              return (
                <td key={c.key} className="h-12 p-0 text-center align-middle">
                  {onPick ? <button type="button" aria-pressed={picked} onClick={() => onPick(r.id, c.key)} className="relative inline-flex size-12 items-center justify-center" aria-label={c.label}>{inner}</button>
                    : <span role="img" aria-label={c.label} className="relative inline-flex size-12 items-center justify-center">{inner}</span>}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
