import { useMemo } from "react"
import { forPlayer } from "@/lib/pronouns"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { KIND_LABEL, KINDS, MIN_GAMES, pointsRecipe, type Kind } from "@/lib/pointsRecipe"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Points recipe (src/lib/pointsRecipe.ts): one bar a player, a normal-length game's points split by where they came from. On the Stats
// page's Shooting tab, and the Player page's with their bar picked out and a line about it.

const FILL: Record<Kind, string> = { two: "var(--team-a)", twoAst: "color-mix(in oklab, var(--team-a) 45%, transparent)", three: "var(--team-b)", threeAst: "color-mix(in oklab, var(--team-b) 45%, transparent)", ft: "var(--muted-foreground)" }
const pct = (x: number) => `${Math.round(x * 100)}%`

export function PointsRecipeCard({ state, highlight, onOpenPlayer }: { state: PooleanState; highlight?: string; onOpenPlayer?: (id: string) => void }) {
  const r = useMemo(() => pointsRecipe(state), [state])
  if (r.rows.length < 3) return null
  const me = highlight ? r.rows.find((x) => x.id === highlight) : undefined
  if (highlight && !me) return null
  const kinds = KINDS.filter((k) => r.league[k] > 0.01)
  const max = Math.max(...r.rows.map((x) => x.perGame))
  const own = (s: Record<Kind, number>) => s.two + s.three
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Points recipe</CardTitle>
        <Hint className="text-sm" text={<>
          Where each player's points come from, a normal-length game's worth: 2s and 3s they made on their own (solid) or off a teammate's pass
          (light). Across the league {pct(own(r.league))} of points come without a pass. Players need {MIN_GAMES} filmed games; filmed games under the
          Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {me && (
          <p>
            {playerName(state, me.id)} scores {me.perGame.toFixed(1)} a game, {pct(own(me.share))} of it {forPlayer(me.id, "on their own")} (league {pct(own(r.league))}) and{" "}
            {pct(me.share.three + me.share.threeAst)} from 3s (league {pct(r.league.three + r.league.threeAst)}).
          </p>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {kinds.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-sm" style={{ background: FILL[k] }} />{KIND_LABEL[k]}</span>)}
        </div>
        <ul className="flex flex-col">
          {r.rows.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => onOpenPlayer?.(x.id)} className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left", x.id === highlight && "bg-muted/60")}
                aria-label={`${playerName(state, x.id)}: ${x.perGame.toFixed(1)} points a game, ${kinds.map((k) => `${pct(x.share[k])} ${KIND_LABEL[k]}`).join(", ")}`}>
                <span className="w-16 shrink-0 truncate font-medium sm:w-24">{playerName(state, x.id)}</span>
                <span className="flex h-4 flex-1 overflow-hidden rounded-sm bg-muted" aria-hidden>
                  <span className="flex h-full" style={{ width: `${(x.perGame / max) * 100}%` }}>
                    {kinds.map((k) => <span key={k} className="h-full" style={{ width: `${x.share[k] * 100}%`, background: FILL[k] }} />)}
                  </span>
                </span>
                <span className="w-9 shrink-0 text-right font-semibold tabular-nums">{x.perGame.toFixed(1)}</span>
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
