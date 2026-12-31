import { useMemo, useState } from "react"
import { forPlayer } from "@/lib/pronouns"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { SquareGrid } from "@/components/SquareGrid"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { distanceGrid, MIN_GUARDED, MIN_SHOTS, ZONE_HEAD, ZONE_LABEL, type Distance } from "@/lib/distanceGrid"
import { playValues } from "@/lib/epa"
import { playerName } from "@/lib/players"
import { FULL } from "@/lib/shotGrid"
import type { PooleanState } from "@/lib/types"

// Shot distance, for and against (src/lib/distanceGrid.ts), on the Stats page's Shooting and Defense tabs in place of the classic tables.

const pct = (x: number) => `${Math.round(x * 100)}%`
const count = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export function DistanceGridCard({ state, against = false, onOpenPlayer }: { state: PooleanState; against?: boolean; onOpenPlayer?: (id: string) => void }) {
  const g = useMemo(() => distanceGrid(state, against), [state, against])
  const [at, setAt] = useState<{ id: string | null; key: string }>({ id: null, key: g.zones[0] })
  if (g.rows.length < 3 || g.zones.length < 2) return null
  const rows = [g.league, ...g.rows]
  const name = (id: string | null) => (id ? playerName(state, id) : "League")
  const most = Math.max(...rows.flatMap((r) => Object.values(r.cells).map((c) => c.share)))
  const zone = at.key as Distance
  const pick = rows.find((r) => r.id === at.id)?.cells[zone]
  const plays = pick && at.id ? playValues(state, [...new Set(pick.plays.map((p) => p.game))]).filter((p) => pick.plays.some((q) => q.game === p.gameId && q.event === p.id)) : []
  const title = against ? "Shot distance against" : "Shot distance"
  return (
    <Card data-panel={title}>
      <CardHeader>
        <CardTitle className="font-display">{title}</CardTitle>
        <Hint className="text-sm" text={against ? <>
          The shots each player guarded, by distance. The number is points allowed a shot, blue when it is fewer than the league allows from
          there and orange when more, and a bigger square is more of the shots they guard. A shot two players guarded counts half to each.
          Players need {MIN_GUARDED} guarded shots; tap a square for its shots.
        </> : <>
          Where each player shoots from. The number is points a shot, blue when it beats the league from the same distance and orange when it does
          not, and a bigger square is a distance they shoot from more. A color stays pale until there are enough shots behind it. Players need{" "}
          {MIN_SHOTS} shots; tap a square for its shots.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <SquareGrid
          heads={g.zones.map((z) => ({ key: z, text: ZONE_HEAD[z], title: ZONE_LABEL[z] }))}
          rows={rows.map((r) => ({
            id: r.id, name: name(r.id),
            cells: g.zones.map((z) => {
              const c = r.cells[z]
              return c ? { key: z, text: c.pps.toFixed(1), tone: ((against ? -1 : 1) * c.lean) / FULL, size: c.share / most, plain: r.id === null, label: `${name(r.id)}, ${ZONE_LABEL[z].toLowerCase()}: ${c.pps.toFixed(1)} points a shot${against ? " allowed" : ""}, ${count(c.made)} of ${count(c.shots)}, ${pct(c.share)} of ${r.id ? forPlayer(r.id, "their") : "all"} shots` } : null
            }),
          }))}
          on={at} onPick={(id, key) => setAt({ id, key })} onOpenPlayer={onOpenPlayer}
        />
        {pick && <p><b>{name(at.id)}</b>, {ZONE_LABEL[zone].toLowerCase()}: {count(pick.made)} of {count(pick.shots)}{against ? " went in" : ""}, {pick.pps.toFixed(2)} points a shot{at.id && g.league.cells[zone] ? ` (league ${g.league.cells[zone]!.pps.toFixed(2)})` : ""}, {pct(pick.share)} of {at.id ? forPlayer(at.id, "the shots they " + (against ? "guard" : "take")) : "all shots"}.</p>}
        {plays.length > 0 && <PlaysToWatch key={`${at.id}${at.key}`} state={state} plays={plays} label={`Watch them (${plays.length})`} />}
      </CardContent>
    </Card>
  )
}
