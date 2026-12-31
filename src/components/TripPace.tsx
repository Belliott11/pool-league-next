import { useMemo } from "react"
import { forPlayer } from "@/lib/pronouns"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dumbbell } from "@/components/Dumbbell"
import { LEAN, LONG, MIN_SHOTS, MIN_SIDE, QUICK, THIN, tripPace, type Bucket } from "@/lib/tripPace"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Quick or patient trips (src/lib/tripPace.ts), on the Stats page's and the Player page's Shooting tabs after Shot choice and shot making.
// Ranked by points a shot on long trips (leaned on the league's); the Player page picks out its player with a line.

const pps = (b: Bucket) => (b.shots ? b.pps.toFixed(2) : "-")

export function TripPaceCard({ state, onOpenPlayer, highlight }: { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  const t = useMemo(() => tripPace(state), [state])
  if (t.league.shots < 20 || t.rows.length < 3) return null
  const L = t.league.buckets
  const backRate = t.league.back.ended ? t.league.back.points / t.league.back.ended : 0
  const me = highlight ? t.rows.find((r) => r.id === highlight) : undefined
  const tone = (v: number, base: number) => (v >= base ? "text-pos" : "text-neg")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Quick or patient trips</CardTitle>
        <Hint className="text-sm" text={<>
          Points a shot by how long the team had had the ball: quick is under {QUICK} seconds since it changed hands, long is {LONG} or more.
          The league scores {L.quick.pps.toFixed(2)} quick, {L.middle.pps.toFixed(2)} in between and {L.long.pps.toFixed(2)} on long trips, so a
          trip that drags usually ends in a bad shot. Second chances after an offensive rebound are left out. Given back is what the other team
          scored on a quick shot right after the player missed or turned it over, per time ({backRate.toFixed(2)} for the league). Ranked by long
          trips, leaning on the league's rate by {LEAN} shots; players need {MIN_SHOTS} timed shots, a dot needs {MIN_SIDE}, and italics mean fewer than {THIN}.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {me && (
          <p>
            <span className="font-semibold">{me.name}</span> scores {pps(me.buckets.quick)} a shot on quick trips ({me.buckets.quick.shots}) and{" "}
            <span className={cn("font-semibold", tone(me.buckets.long.pps, L.long.pps))}>{pps(me.buckets.long)}</span> on long ones ({me.buckets.long.shots}),
            and {Math.round(me.longShare * 100)}% of {forPlayer(me.id, "their shots come late. After their misses and turnovers")} the other team scored{" "}
            {me.backPer.toFixed(2)} quick points a time.
          </p>
        )}
        <Dumbbell from="Quick" to="Long" highlight={highlight} onOpenPlayer={onOpenPlayer} rows={[
          { id: null, name: "League", from: L.quick.pps, to: L.long.pps, label: `League: ${pps(L.quick)} a shot quick, ${pps(L.long)} on long trips`, note: <>In between {pps(L.middle)}, given back {backRate.toFixed(2)}</> },
          ...t.rows.map((r) => ({
            id: r.id, name: r.name, from: r.buckets.quick.shots >= MIN_SIDE ? r.buckets.quick.pps : null, to: r.buckets.long.shots >= MIN_SIDE ? r.buckets.long.pps : null, thin: r.thin,
            label: `${r.name}: ${pps(r.buckets.quick)} a shot quick on ${r.buckets.quick.shots}, ${pps(r.buckets.long)} on long trips on ${r.buckets.long.shots}`,
            note: <>{r.buckets.quick.shots} quick, {r.buckets.long.shots} long. In between {pps(r.buckets.middle)}, given back {r.backPer.toFixed(2)}</>,
          })),
        ]} />
      </CardContent>
    </Card>
  )
}
