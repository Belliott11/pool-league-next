import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { LEAN, MIN_PAIR, MIN_PLAYER, pairKey, partnerGrid } from "@/lib/partnerGrid"
import type { PooleanState } from "@/lib/types"

// Partner grid (src/lib/partnerGrid.ts): a square for every pair of regulars, blue when they win together, orange when they do not, the
// record inside. On the Stats page's Matchups tab, and the Player page's with their row and column outlined (never faded: fading fails contrast).

const tint = (rate: number) => {
  const d = Math.min(1, Math.abs(rate - 0.5) / 0.3)
  return `color-mix(in oklab, ${rate >= 0.5 ? "var(--pos)" : "var(--neg)"} ${Math.round(12 + d * 30)}%, transparent)`
}

export function PartnerGridCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const g = useMemo(() => partnerGrid(state), [state])
  if (g.ids.length < 4) return null
  if (pid && !g.ids.includes(pid)) return null
  const first = (id: string) => playerName(state, id).split(" ")[0]
  const best = pid
    ? g.ids.filter((o) => o !== pid).map((o) => ({ o, c: g.cells.get(pairKey(pid, o)) })).filter((x) => x.c && x.c.gp >= MIN_PAIR).sort((a, b) => b.c!.rate - a.c!.rate)
    : []
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Partner grid</CardTitle>
        <Hint className="text-sm" text={<>
          Every pair of regulars on the same team: the record together, blue when they win more than they lose and orange when they do not, deeper
          the further from even (leaning toward even by {LEAN} games). A plain square is under {MIN_PAIR} games together. Every result counts; uneven
          games only when the Filters include them. Players need {MIN_PLAYER} games.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="overflow-x-auto">
          <table className="mx-auto border-separate border-spacing-0.5 text-xs" aria-label="Record together for each pair">
            <thead>
              <tr>
                <th />
                {g.ids.map((c) => <th key={c} scope="col" className={`w-9 px-0.5 pb-1 text-center font-semibold ${c === pid ? "text-foreground" : "text-muted-foreground"}`}><span className="block truncate">{first(c)}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {g.ids.map((r) => (
                <tr key={r}>
                  <th scope="row" className={`pr-1.5 text-right font-semibold ${r === pid ? "text-foreground" : "text-muted-foreground"}`}>{first(r)}</th>
                  {g.ids.map((c) => {
                    if (r === c) return <td key={c} className="size-9 rounded bg-muted/40" />
                    const cell = g.cells.get(pairKey(r, c))
                    const on = !pid || r === pid || c === pid
                    const shown = cell && cell.gp >= MIN_PAIR
                    return (
                      <td key={c} className={`size-9 rounded text-center tabular-nums ${shown ? "font-semibold" : "text-muted-foreground"}`}
                        style={{ background: shown ? tint(cell.rate) : undefined, outline: pid && on ? "2px solid var(--foreground)" : shown ? undefined : "1px dashed var(--border)", outlineOffset: -2 }}
                        title={cell ? `${first(r)} and ${first(c)}: ${cell.w}-${cell.gp - cell.w}` : undefined}>
                        {cell ? `${cell.w}-${cell.gp - cell.w}` : ""}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pid && best.length > 0 && (
          <p>
            {first(pid)} wins most with {first(best[0].o)} ({best[0].c!.w}-{best[0].c!.gp - best[0].c!.w})
            {best.length > 1 ? <> and least with {first(best.at(-1)!.o)} ({best.at(-1)!.c!.w}-{best.at(-1)!.c!.gp - best.at(-1)!.c!.w})</> : null}.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
