import { useMemo, useState } from "react"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playValues } from "@/lib/epa"
import { playerName } from "@/lib/players"
import { FULL, MIN_SHOTS, shotGrid, type GridCell } from "@/lib/shotGrid"
import { KIND_LABEL, type Kind } from "@/lib/shotMix"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Shot types (src/lib/shotGrid.ts), on the Stats page's Shooting tab in place of the classic Shot Type Efficiency text: a square a player and
// kind of shot, bigger the more of their shots it is, blue when it scores better than the league's average shot and orange when worse.

const HEAD: Record<Kind, string> = { catch: "Catch", drive: "Drive", move: "Move", dunk: "Dunk", heave: "Heave", other: "Other" }
const pct = (x: number) => `${Math.round(x * 100)}%`

export function ShotGridCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer?: (id: string) => void }) {
  const g = useMemo(() => shotGrid(state), [state])
  const [at, setAt] = useState<{ id: string | null; kind: Kind }>({ id: null, kind: g.kinds[0] })
  if (g.rows.length < 3 || g.kinds.length < 2) return null
  const rows = [g.league, ...g.rows]
  const name = (id: string | null) => (id ? playerName(state, id) : "League")
  const pick = rows.find((r) => r.id === at.id)?.cells[at.kind]
  const plays = pick ? playValues(state, [...new Set(pick.plays.map((p) => p.game))]).filter((p) => pick.plays.some((q) => q.game === p.gameId && q.event === p.id)) : []
  const most = Math.max(...rows.flatMap((r) => Object.values(r.cells).map((c) => c.share)))
  const paint = (c: GridCell) => `color-mix(in oklab, var(${c.lean >= 0 ? "--pos" : "--neg"}) ${Math.round(Math.min(1, Math.abs(c.lean) / FULL) * 75 + 10)}%, var(--card))`
  return (
    <Card data-panel="Shot types">
      <CardHeader>
        <CardTitle className="font-display">Shot types</CardTitle>
        <Hint className="text-sm" text={<>
          A bigger square is a shot they take more, and the number is points a shot. Blue scores better than the league's average shot
          ({g.league.pps.toFixed(2)}), orange worse, and a color stays pale until there are enough shots behind it. Tap a square for its shots. Players need {MIN_SHOTS} shots;
          filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <table className="w-full table-fixed border-separate border-spacing-y-1">
          <thead>
            <tr>
              <th className="w-16 text-left text-xs font-medium text-muted-foreground sm:w-24">Player</th>
              {g.kinds.map((k) => <th key={k} title={KIND_LABEL[k]} className="text-center text-xs font-medium text-muted-foreground">{HEAD[k]}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id ?? "league"}>
                <th scope="row" className="truncate text-left font-medium">
                  {r.id ? <button type="button" className="min-h-11 hover:underline" onClick={() => onOpenPlayer?.(r.id!)}>{name(r.id)}</button> : "League"}
                </th>
                {g.kinds.map((k) => {
                  const c = r.cells[k]
                  const on = at.id === r.id && at.kind === k
                  return (
                    <td key={k} className="h-12 p-0 text-center align-middle">
                      {c && (
                        <button type="button" aria-pressed={on} onClick={() => setAt({ id: r.id, kind: k })} className="relative inline-flex size-12 items-center justify-center"
                          aria-label={`${name(r.id)}, ${KIND_LABEL[k].toLowerCase()}: ${c.pps.toFixed(1)} points a shot, ${c.made} of ${c.shots}, ${pct(c.share)} of their shots`}>
                          <span aria-hidden className={cn("absolute rounded-md", on && "ring-2 ring-foreground")} style={{ width: 16 + 30 * Math.sqrt(c.share / most), height: 16 + 30 * Math.sqrt(c.share / most), background: paint(c) }} />
                          <span aria-hidden className="relative rounded-sm bg-card/85 px-0.5 text-xs font-semibold tabular-nums">{c.pps.toFixed(1)}</span>
                        </button>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {pick && (
          <p>
            <b>{name(at.id)}</b>, {KIND_LABEL[at.kind].toLowerCase()}: {pick.made} of {pick.shots}, {pick.pps.toFixed(2)} points a shot, {pct(pick.share)} of {at.id ? "their" : "all"} shots.
          </p>
        )}
        {at.id && plays.length > 0 && <PlaysToWatch key={`${at.id}${at.kind}`} state={state} plays={plays} label={`Watch them (${plays.length})`} />}
      </CardContent>
    </Card>
  )
}
