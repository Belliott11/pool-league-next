import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { MIN_BOARDS, secondChances } from "@/lib/secondChances"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"

// Second chances (src/lib/secondChances.ts): a bar a player, as long as their offensive rebounds, the blue part the ones that became a basket.
export function SecondChancesCard({ state, version, onOpenPlayer }: { state: PooleanState; version: unknown; onOpenPlayer?: (id: string) => void }) {
  const rows = useMemo(() => secondChances(), [version]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return null
  const most = Math.max(...rows.map((r) => r.boards))
  const boards = rows.reduce((n, r) => n + r.scored + r.nothing, 0)
  const scored = rows.reduce((n, r) => n + r.scored, 0)
  const untimed = rows.some((r) => r.untimed > 0)
  const key = (cls: string, text: string) => <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("size-3 rounded-sm", cls)} />{text}</span>
  return (
    <Card data-panel="Second-Chance Conversion">
      <CardHeader>
        <CardTitle className="font-display">Second chances</CardTitle>
        <Hint className="text-sm" text={`Each player's offensive rebounds, and how many turned into a basket they made or set up soon after. Italics are under ${MIN_BOARDS}. Filmed games under the Filters.`} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {boards > 0 && <p>The league turns <b>{Math.round((scored / boards) * 100)}%</b> of its offensive rebounds into a basket, {scored} of {boards}.</p>}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {key("bg-[var(--team-a)]", "Became a basket")}{key("bg-muted-foreground/40", "Came to nothing")}{untimed && key("border border-dashed border-muted-foreground", "No video time")}
        </p>
        <ul className="flex flex-col divide-y">
          {rows.map((r) => {
            const thin = r.scored + r.nothing < MIN_BOARDS
            const w = (n: number) => ({ width: `${(n / most) * 100}%` })
            return (
              <li key={r.id}>
                <button type="button" disabled={!onOpenPlayer} onClick={() => onOpenPlayer?.(r.id)} className={cn("flex min-h-11 w-full items-center gap-2 text-left", thin && "italic")}
                  aria-label={`${playerName(state, r.id)}: ${r.boards} offensive rebounds, ${r.scored} became a basket${r.untimed ? `, ${r.untimed} with no video time` : ""}`}>
                  <span className="w-16 shrink-0 truncate font-medium sm:w-24">{playerName(state, r.id)}</span>
                  <span aria-hidden className="flex h-5 flex-1 gap-0.5">
                    {r.scored > 0 && <span className="rounded-sm bg-[var(--team-a)]" style={w(r.scored)} />}
                    {r.nothing > 0 && <span className="rounded-sm bg-muted-foreground/40" style={w(r.nothing)} />}
                    {r.untimed > 0 && <span className="rounded-sm border border-dashed border-muted-foreground" style={w(r.untimed)} />}
                  </span>
                  <span className="w-20 shrink-0 text-right tabular-nums">
                    <span className="block font-semibold">{r.scored} of {r.scored + r.nothing}</span>
                    <span className="block text-xs text-muted-foreground">{r.share === null ? "" : `${Math.round(r.share * 100)}%`}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
