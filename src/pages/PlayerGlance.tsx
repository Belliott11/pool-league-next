import { useMemo } from "react"
import { currentSet, teamOf } from "@/lib/seasonTeams"
import { TeamChip } from "@/components/TeamChip"
import { Card, CardContent } from "@/components/ui/card"
import { MixtapeButton } from "@/components/ReelButton"
import { playerName } from "@/lib/players"
import { playerGlance, RANKED_GP } from "@/lib/playerGlance"
import type { PooleanState } from "@/lib/types"

// The few numbers someone opening a player's page wants first: where they stand, how often they win, how much they set up and how well they shoot, and one
// line each on what they do best and what to work on (from the scouting report). Everything else is in the tabs below.
export function PlayerGlance({ state, pid }: { state: PooleanState; pid: string }) {
  const set = currentSet(state)
  const team = set && !set.drafting ? teamOf(set, pid) : null
  const g = useMemo(() => playerGlance(state, pid), [state, pid])
  if (!g) return null
  const { rank, ranked, comp } = g

  const tiles: { label: string; value: string; sub: string }[] = [
    { label: "Standing", value: rank ? `#${rank}` : "Unranked", sub: rank ? `of ${ranked} by Two-Way/G` : `needs ${RANKED_GP} games` },
    { label: "Win rate", value: g.winPct === null ? "None yet" : `${Math.round(g.winPct)}%`, sub: `${g.gp} game${g.gp === 1 ? "" : "s"}` },
    { label: "Assists/G", value: g.ast.toFixed(1), sub: "per game" },
    { label: "True shooting", value: g.ts === null ? "No shots" : `${g.ts}%`, sub: "3s and free throws count" },
  ]
  const best = g.best
  const work = g.work

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-muted-foreground">At a glance</h2>
          {team && (
            <a href="#/games/teams" className="text-xs hover:underline">
              Season team: <TeamChip team={team} />
              {team.captain === pid ? " (captain)" : ""}
            </a>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="flex flex-col rounded-lg bg-muted/50 p-3">
              <dt className="text-xs text-muted-foreground">{t.label}</dt>
              <dd className="font-display text-2xl font-bold tabular-nums">{t.value}</dd>
              <dd className="text-xs text-muted-foreground">{t.sub}</dd>
            </div>
          ))}
        </dl>
        {(best || work || comp) && (
          <ul className="flex flex-col gap-1 text-sm">
            {comp && (
              <li>
                <span className="font-semibold">Plays like:</span> {comp.name}
                {comp.why && <span className="text-muted-foreground"> ({comp.why})</span>}
              </li>
            )}
            {best && (
              <li>
                <span className="font-semibold">Best at:</span> {best.label} ({best.text}; {best.vs})
              </li>
            )}
            {work && (
              <li>
                <span className="font-semibold">Work on:</span> {work.label} ({work.text}; {work.vs})
              </li>
            )}
            {g.close && (
              <li>
                <span className="font-semibold">And:</span> {g.close.label} ({g.close.text}; {g.close.vs})
              </li>
            )}
          </ul>
        )}
        <MixtapeButton pid={pid} name={playerName(state, pid)} />
      </CardContent>
    </Card>
  )
}
