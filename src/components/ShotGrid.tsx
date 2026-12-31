import { useMemo, useState } from "react"
import { forPlayer } from "@/lib/pronouns"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { SquareGrid } from "@/components/SquareGrid"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playValues } from "@/lib/epa"
import { playerName } from "@/lib/players"
import { FULL, MIN_SHOTS, shotGrid } from "@/lib/shotGrid"
import { KIND_LABEL, type Kind } from "@/lib/shotMix"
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
        <SquareGrid
          heads={g.kinds.map((k) => ({ key: k, text: HEAD[k], title: KIND_LABEL[k] }))}
          rows={rows.map((r) => ({
            id: r.id, name: name(r.id),
            cells: g.kinds.map((k) => {
              const c = r.cells[k]
              return c ? { key: k, text: c.pps.toFixed(1), tone: c.lean / FULL, size: c.share / most, label: `${name(r.id)}, ${KIND_LABEL[k].toLowerCase()}: ${c.pps.toFixed(1)} points a shot, ${c.made} of ${c.shots}, ${pct(c.share)} of ${r.id ? forPlayer(r.id, "their") : "all"} shots` } : null
            }),
          }))}
          on={{ id: at.id, key: at.kind }} onPick={(id, kind) => setAt({ id, kind: kind as Kind })} onOpenPlayer={onOpenPlayer}
        />
        {pick && (
          <p>
            <b>{name(at.id)}</b>, {KIND_LABEL[at.kind].toLowerCase()}: {pick.made} of {pick.shots}, {pick.pps.toFixed(2)} points a shot, {pct(pick.share)} of {at.id ? forPlayer(at.id, "their") : "all"} shots.
          </p>
        )}
        {at.id && plays.length > 0 && <PlaysToWatch key={`${at.id}${at.kind}`} state={state} plays={plays} label={`Watch them (${plays.length})`} />}
      </CardContent>
    </Card>
  )
}
