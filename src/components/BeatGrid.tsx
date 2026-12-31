import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { bestAndWorst, beatGrid, MIN_MEET, versusKey, type Versus } from "@/lib/beatGrid"
import { LEAN, MIN_PLAYER } from "@/lib/partnerGrid"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// Who beats whom (src/lib/beatGrid.ts): a square for every pair of regulars on opposite teams, read along the row. A tap opens the two on
// Settle it. On the Stats page's Matchups tab, and the Player page's with their row and column outlined.

const tint = (rate: number) => `color-mix(in oklab, ${rate >= 0.5 ? "var(--pos)" : "var(--neg)"} ${Math.round(12 + Math.min(1, Math.abs(rate - 0.5) / 0.3) * 30)}%, transparent)`
const rec = (v: Versus) => `${v.w}-${v.l}`

export function BeatGridCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const g = useMemo(() => beatGrid(state), [state])
  if (g.ids.length < 4 || (pid && !g.ids.includes(pid))) return null
  const first = (id: string) => playerName(state, id).split(" ")[0]
  const at = (r: string, c: string) => g.cells.get(versusKey(r, c))
  const mine = pid ? bestAndWorst(g, pid) : null
  const head = (id: string) => (id === pid ? "text-foreground" : "text-muted-foreground")
  return (
    <Card data-panel="Who beats whom">
      <CardHeader>
        <CardTitle className="font-display">Who beats whom</CardTitle>
        <Hint className="text-sm" text={<>
          Everyone's record against everyone else. Read along a row: blue when that player wins more than they lose against the name at the top, orange
          when they lose more, deeper the further from even (leaning toward even by {LEAN} games). Italics with no color mean under {MIN_MEET} games. Every
          result counts, whatever the Filters. Players need {MIN_PLAYER} games. Tap a square to open the two on Settle it.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {pid && mine && (mine.beats || mine.losesTo) ? (
          <p>
            {mine.beats ? `${first(pid)} does best against ${first(mine.beats)} (${rec(at(pid, mine.beats)!)})` : `${first(pid)} is ahead of nobody`}
            {mine.losesTo ? ` and worst against ${first(mine.losesTo)} (${rec(at(pid, mine.losesTo)!)})` : " and is behind nobody"}.
          </p>
        ) : !pid && g.edge ? <p>The biggest edge is {first(g.edge.id)} over {first(g.edge.over)}, {rec(g.edge.v)}.</p> : null}
        <div>
          <table className="mx-auto w-full max-w-lg table-fixed border-separate border-spacing-0.5 text-[11px] sm:text-xs" aria-label="Each player's record against each other player, the row's wins first">
            <thead>
              <tr>
                <th className="w-9 sm:w-14" />
                {g.ids.map((c) => <th key={c} scope="col" className={`pb-1 text-center font-semibold ${head(c)}`}><span className="block truncate">{first(c)}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {g.ids.map((r) => (
                <tr key={r}>
                  <th scope="row" className={`pr-1 text-right font-semibold ${head(r)}`}><span className="block truncate">{first(r)}</span></th>
                  {g.ids.map((c) => {
                    if (r === c) return <td key={c} className="h-9 rounded bg-muted/40" />
                    const v = at(r, c)
                    const shown = !!v && v.w + v.l >= MIN_MEET
                    return (
                      <td key={c} className="h-9 p-0">
                        {v && (
                          <a href={`#/games/h2h/${r},${c}`} aria-label={`${first(r)} against ${first(c)}: ${rec(v)}`} className={`flex h-9 items-center tracking-tight justify-center rounded tabular-nums ${shown ? "font-semibold" : "italic text-muted-foreground"}`}
                            style={{ background: shown ? tint(v.rate) : undefined, outline: r === pid || c === pid ? "2px solid var(--foreground)" : undefined, outlineOffset: -2 }}>
                            {rec(v)}
                          </a>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
