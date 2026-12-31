import { useMemo } from "react"
import { forPlayer } from "@/lib/pronouns"
import { CourtMap, courtX, courtY } from "@/components/CourtMap"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MIN_MAKES, passMap, THIN } from "@/lib/passMap"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import { ZONE_TEXT } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Off a pass or on their own (src/lib/passMap.ts): every made shot on the court, filled when a teammate set it up and a ring when not, with
// the share off a pass from each part under it. On the Stats page's Passing tab for the league, and the Player page's for that scorer.

const pct = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`

export function PassMapCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const all = useMemo(() => passMap(state), [state])
  const m = useMemo(() => (pid ? passMap(state, pid) : all), [state, pid, all])
  if (m.dots.length < MIN_MAKES) return null
  const name = pid ? playerName(state, pid) : ""
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `${name}'s makes: off a pass or alone` : "Off a pass or on their own, by spot"}</CardTitle>
        <Hint className="text-sm" text={<>
          Every made 2 and 3 where it was taken: filled blue off a teammate's pass, a gold ring when {forPlayer(pid ?? null, "they made it on their own")}. The dashed line is
          the 3-point line. Filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p>
          {pct(m.passed, m.dots.length)} of {pid ? `${name}'s` : "the league's"} {m.dots.length} makes came off a pass{pid && ` (league ${pct(all.passed, all.dots.length)})`}.
        </p>
        <CourtMap label={`${m.passed} makes off a pass and ${m.dots.length - m.passed} ${forPlayer(pid ?? null, "on their own")}. ${m.zones.map((z) => `${ZONE_TEXT[z.zone]} ${z.passed} of ${z.makes} off a pass`).join(", ")}.`}>
          {m.dots.map((d, i) => (d.passed
            ? <circle key={i} cx={courtX(d.x, 3)} cy={courtY(d.y)} r="3.6" fill="var(--team-a)" stroke="var(--card)" strokeWidth="0.8" aria-hidden />
            : <circle key={i} cx={courtX(d.x, 3)} cy={courtY(d.y)} r="3.2" fill="none" stroke="var(--team-b)" strokeWidth="1.8" aria-hidden />))}
        </CourtMap>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full bg-team-a" />Off a pass</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full border-2 border-team-b" />{forPlayer(pid ?? null, "On their own")}</span>
        </div>
        <ul className="flex flex-col gap-2">
          {m.zones.map((z) => (
            <li key={z.zone} className={cn("flex items-center gap-2", z.makes < THIN && "italic")}>
              <span className="w-32 shrink-0 text-xs">{ZONE_TEXT[z.zone]}</span>
              <span className="flex h-3 flex-1 overflow-hidden rounded-sm bg-team-b" aria-hidden><span className="h-full bg-team-a" style={{ width: pct(z.passed, z.makes) }} /></span>
              <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{z.passed} of {z.makes}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Blue is the share off a pass. Italics: under {THIN} makes.</p>
      </CardContent>
    </Card>
  )
}
