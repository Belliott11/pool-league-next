import { useMemo, useState } from "react"
import { courtX, courtY, CourtMap } from "@/components/CourtMap"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { BLUE, Frame, GREY, Key, Lines, splitBar } from "@/components/TableCharts"
import { joinNames } from "@/lib/format"
import { playerName } from "@/lib/players"
import { forPlayer } from "@/lib/pronouns"
import { MIN_POINTS, spotCounts, spotOwners, type Spot } from "@/lib/spotOwners"
import { ZONE_TEXT } from "@/lib/valueMap"
import type { PooleanState } from "@/lib/types"

// Who owns which spot (src/lib/spotOwners.ts): the court with the face of whoever has scored the most from each part of it. A tap on a face
// lists everyone from there, with their film. On the Stats page's Shooting tab.

export function SpotOwnersCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer?: (id: string) => void }) {
  const spots = useMemo(() => spotOwners(state), [state])
  const [at, setAt] = useState<string | null>(null)
  if (spots.length < 3 || !spots.some((s) => s.owners.length)) return null
  const spot = spots.find((s) => s.zone === at) ?? spots[0]
  const first = (id: string) => playerName(state, id).split(" ")[0]
  const say = (s: Spot) => (s.owners.length ? joinNames(s.owners.map(first)) : "Up for grabs")
  const counts = spotCounts(spots)
  const most = counts.filter((c) => c.n === counts[0].n)
  const wide = Math.max(...spot.rows.map((r) => r.shots))
  return (
    <Frame title="Who owns which spot" hint={`Whoever has scored the most points from each part of the court, and how many. Two level at the top share it; with more than two, or under ${MIN_POINTS} points, it is up for grabs. It counts points, so more shots help. Tap a spot for everyone who has shot from there.`}>
      <p>{most.length > 1 ? `${joinNames(most.map((c) => first(c.id)))} own ${most[0].n} each.` : `${playerName(state, most[0].id)} owns the most, ${most[0].n} of ${spots.length}.`}</p>
      <div className="relative mx-auto w-full max-w-sm">
        <CourtMap label={`Who has scored the most from each part of the court. ${spots.map((s) => `${ZONE_TEXT[s.zone]}: ${say(s)}`).join(". ")}.`}>{null}</CourtMap>
        {spots.map((s) => (
          <button key={s.zone} type="button" aria-pressed={s === spot} aria-label={`${ZONE_TEXT[s.zone]}: ${say(s)}${s.owners.length ? `, ${s.rows[0].points} points` : ""}`} onClick={() => setAt(s.zone)}
            className="absolute flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-0.5 rounded-md focus-visible:outline-2" style={{ left: `${courtX(s.x, 12) / 2}%`, top: `${((s.zone === "close" ? Math.min(121, courtY(s.y)) : courtY(s.y) - 6) / 160) * 100}%` }}>
            <span className={`flex -space-x-2 rounded-full ${s === spot ? "ring-2 ring-foreground ring-offset-2 ring-offset-card" : ""}`}>
              {s.owners.length ? s.owners.map((id) => <PlayerAvatar key={id} id={id} name={playerName(state, id)} className="size-9" />) : <span className="flex size-9 items-center justify-center rounded-full border border-muted-foreground bg-card text-base font-semibold">?</span>}
            </span>
            <span className="rounded-sm bg-card px-1 text-xs font-semibold tabular-nums">{s.owners.length ? s.rows[0].points : "Open"}</span>
          </button>
        ))}
      </div>
      <h4 className="font-semibold" aria-live="polite">{ZONE_TEXT[spot.zone]}: {say(spot)}</h4>
      <Key parts={[{ label: "Went in", fill: BLUE }, { label: "Missed", fill: GREY }]} />
      <Lines key={spot.zone} state={state} onOpenPlayer={onOpenPlayer} rows={spot.rows.map((r) => ({
        key: r.id, name: first(r.id), player: r.id, plays: r.plays, value: `${r.points} ${r.points === 1 ? "point" : "points"}`, under: `${r.made} of ${r.shots}`,
        detail: forPlayer(r.id, `${r.made} of ${r.shots} went in, ${(r.points / r.shots).toFixed(2)} points a shot, ${Math.round((r.points / Math.max(1, spot.points)) * 100)}% of everyone's points from there.`),
        bar: <span className="block" style={{ width: `${(r.shots / wide) * 100}%` }}>{splitBar({ parts: [r.made, r.shots - r.made] }, [BLUE, GREY])}</span>,
      }))} />
    </Frame>
  )
}
