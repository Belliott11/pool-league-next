import { useMemo } from "react"
import { CourtMap, courtX, courtY } from "@/components/CourtMap"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { shotSheet, THIN } from "@/lib/shotSheet"
import { ZONE_TEXT } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Everyone's shots side by side (src/lib/shotSheet.ts), on the Stats page's Shooting tab: a small court a player. A tap opens the player.

export function ShotSheetCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const sheets = useMemo(() => shotSheet(state), [state])
  if (sheets.length < 2) return null
  const name = (id: string) => playerName(state, id)
  return (
    <Card data-panel="Everyone's shots">
      <CardHeader>
        <CardTitle className="font-display">Everyone's shots</CardTitle>
        <Hint className="text-sm" text={`Every shot with a marked spot, a court a player, most shots first. The net is at the bottom and the dashed line is the 3-point line. Italics mean under ${THIN} shots. Tap a player to open their page.`} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p className="flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-primary" /> Went in</span>
          <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full border-[1.5px] border-muted-foreground" /> Missed</span>
        </p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
          {sheets.map((s) => {
            const thin = s.shots.length < THIN
            const count = `${s.made} of ${s.shots.length} went in`
            return (
              <button key={s.id} type="button" onClick={() => onOpenPlayer(s.id)} className="flex flex-col gap-1 text-left hover:opacity-90">
                <span className={`truncate font-semibold ${thin ? "italic" : ""}`}>{name(s.id)}</span>
                <CourtMap label={`${name(s.id)}: ${count}`}>
                  {[...s.shots].sort((a, b) => Number(a.made) - Number(b.made)).map((p, i) => (
                    <circle key={i} cx={courtX(p.x, 4)} cy={courtY(p.y)} r={5} fill={p.made ? "var(--primary)" : "none"} fillOpacity={0.85} stroke={p.made ? "none" : "var(--muted-foreground)"} strokeWidth={1.8} />
                  ))}
                </CourtMap>
                <span className={`text-xs text-muted-foreground ${thin ? "italic" : ""}`}>{count}{s.most ? `. Top spot: ${ZONE_TEXT[s.most].replace(/^./, (c) => c.toLowerCase())}` : ""}</span>
              </button>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
