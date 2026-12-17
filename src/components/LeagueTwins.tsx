import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { computeLeaderboard } from "@/lib/legacy-core"
import { leagueTwins, type Twin } from "@/lib/leagueTwins"
import { MIN_GAMES, MIN_SHOTS } from "@/lib/nbaComps"
import { playerName } from "@/lib/players"
import { metricsFor, type BoardRow } from "@/lib/scouting"
import type { PooleanState } from "@/lib/types"

// League twins (src/lib/leagueTwins.ts) on the Player page's Matchups tab: the closest style in this league and the most unlike one.
// Reads the classic layer like At a glance, so the page has synced it.

const sure = (s: number) => `${Math.round(Math.abs(s) * 100)}%`

export function LeagueTwinsCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid: string; onOpenPlayer?: (id: string) => void }) {
  const t = useMemo(() => leagueTwins(metricsFor(state, computeLeaderboard() as BoardRow[])).get(pid), [state, pid])
  if (!t) return null
  const name = (id: string) => playerName(state, id)
  const who = (x: Twin) => (
    <button type="button" className="font-semibold hover:underline" onClick={() => onOpenPlayer?.(x.id)}>{name(x.id)}</button>
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">League twins</CardTitle>
        <Hint className="text-sm" text={<>
          The same eight traits as Plays like (scoring, passing, rebounding, defense, range, the rim, efficiency, making their own shot), each
          against this league, compared by style rather than volume. Needs {MIN_GAMES} filmed games and {MIN_SHOTS} shots.
        </>} />
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Plays most like {who(t.twin)} ({sure(t.twin.match)} alike).{t.twin.why ? <> Like {name(pid)}, {name(t.twin.id)} {t.twin.why}.</> : null}
        </p>
        <p>
          Least like {who(t.opposite)}{t.opposite.why ? <>: {name(pid)} {t.opposite.why}, {name(t.opposite.id)} {t.opposite.theirs}.</> : "."}
        </p>
      </CardContent>
    </Card>
  )
}
