import { useId, useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { leadTracker, type Lead } from "@/lib/leadTracker"
import { playerName } from "@/lib/players"
import { TEAM } from "@/lib/teamColors"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Lead tracker (src/lib/leadTracker.ts): one band a filmed game, blue above the line while Team A led and gold below while Team B did, as
// tall as the lead, every game on the same scale. On the Stats page's Winning tab.

const W = 300
const H = 64

function Band({ l, top }: { l: Lead; top: number }) {
  const id = useId()
  const n = l.margins.length
  const y = (m: number) => H / 2 - (m / top) * (H / 2 - 2)
  // A step per basket: the lead holds until the next one goes in.
  const d = `M0,${H / 2} ${l.margins.map((m, i) => `L${((i / n) * W).toFixed(1)},${y(m).toFixed(1)} L${(((i + 1) / n) * W).toFixed(1)},${y(m).toFixed(1)}`).join(" ")} L${W},${H / 2} Z`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <clipPath id={`${id}a`}><rect x={0} y={0} width={W} height={H / 2} /></clipPath>
      <clipPath id={`${id}b`}><rect x={0} y={H / 2} width={W} height={H / 2} /></clipPath>
      <path d={d} fill="var(--team-a)" clipPath={`url(#${id}a)`} />
      <path d={d} fill="var(--team-b)" clipPath={`url(#${id}b)`} />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="var(--muted-foreground)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function LeadTrackerCard({ state }: { state: PooleanState }) {
  const list = useMemo(() => leadTracker(state), [state])
  const [by, setBy] = useState<"new" | "back">("new")
  if (list.length < 2) return null
  const shown = by === "new" ? list : list.filter((l) => l.hole > 0).sort((a, b) => b.hole - a.hole)
  const top = Math.max(...list.flatMap((l) => [l.bestA, l.bestB]))
  const back = [...list].sort((a, b) => b.hole - a.hole)[0]
  const names = (ids: string[]) => ids.map((id) => playerName(state, id)).join(", ")
  const swaps = list.reduce((s, l) => s + l.changes, 0)
  return (
    <Card data-panel="Lead tracker">
      <CardHeader>
        <CardTitle className="font-display">Lead tracker</CardTitle>
        <Hint className="text-sm" text={<>
          Who led every filmed game and by how much, from the first basket to the last. Blue above the line is Team A's lead, gold below it Team
          B's, and every game is on the same scale, so a tall band is a blowout. Every filmed game shows, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p>
          The lead has changed hands {swaps} {swaps === 1 ? "time" : "times"} in {list.length} games.
          {back.hole > 0 && ` The biggest comeback was from ${back.hole} down, on ${formatDateDisplay(back.date)}.`}
        </p>
        <div className="flex gap-2" role="group" aria-label="Which games">
          {([["new", "Newest first"], ["back", "Comebacks"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={by === v} onClick={() => setBy(v)} className={cn("min-h-11 rounded-md border px-3 text-sm", by === v ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{label}</button>
          ))}
        </div>
        {shown.length === 0 && <p className="text-muted-foreground">No winner has been behind yet.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {shown.map((l) => {
            const g = state.games.find((x) => x.id === l.id)!
            const most = l.a > l.b ? l.bestA : l.bestB
            const note = l.hole > 0 ? `Came back from ${l.hole} down` : "Never behind"
            const body = (
              <>
                <span className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                  <span>{formatDateDisplay(l.date)}</span>
                  <span className="text-sm font-bold tabular-nums"><span className={TEAM.A.text}>{l.a}</span>-<span className={TEAM.B.text}>{l.b}</span></span>
                </span>
                <span className="truncate text-xs"><span className={TEAM.A.text}>{names(g.teamA)}</span></span>
                <Band l={l} top={top} />
                <span className="truncate text-xs"><span className={TEAM.B.text}>{names(g.teamB)}</span></span>
                <span className="text-xs text-muted-foreground">{note}, up {most} at most{l.changes > 0 && `, ${l.changes} lead change${l.changes > 1 ? "s" : ""}`}</span>
              </>
            )
            const label = `${formatDateDisplay(l.date)}, ${names(g.teamA)} ${l.a}, ${names(g.teamB)} ${l.b}. Winners: ${note.toLowerCase()}, up ${most} at most.`
            return (
              <li key={l.id}>
                <a href={`#/games/game/${encodeURIComponent(l.id)}`} aria-label={label} className="flex w-full flex-col gap-1 rounded-xl border bg-card p-2 text-left active:scale-[0.99] focus-visible:outline-2">{body}</a>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
