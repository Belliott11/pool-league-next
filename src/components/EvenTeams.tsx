import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Scale } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { evenLists, favChance, isUpset, type EvenLists, type Matchup } from "@/lib/evenTeams"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// How even were the teams? Every result's pre-game call and final score: the most even and lopsided matchups, upsets, closest finals and
// blowouts (evenTeams.ts).

type View = keyof Pick<EvenLists, "even" | "lopsided" | "upsets" | "closest" | "blowouts">

const VIEWS: { key: View; label: string; note: string }[] = [
  { key: "even", label: "Most even", note: "Matchups the pre-game call had closest to a coin flip." },
  { key: "lopsided", label: "Most lopsided", note: "Matchups the pre-game call was surest about." },
  { key: "upsets", label: "Upsets", note: "The favourite lost, biggest favourites first." },
  { key: "closest", label: "Closest finals", note: "Smallest winning margins, from games with a final score." },
  { key: "blowouts", label: "Blowouts", note: "Biggest winning margins, from games with a final score." },
]

const pct = (x: number) => `${Math.round(x * 100)}%`

function Row({ m, name }: { m: Matchup; name: (id: string) => string }) {
  const team = (ids: string[], won: boolean) => (
    <span className={won ? "font-semibold" : "text-muted-foreground"}>{ids.map(name).join(", ")}</span>
  )
  const fav = favChance(m)
  const favSide = m.pA === null || m.pA === 0.5 ? null : m.pA > 0.5 ? "A" : "B"
  const sizes = m.a.length !== m.b.length ? `${m.a.length} on ${m.b.length}` : null
  const body = (
    <>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        {team(m.a, m.winner === "A")}
        <span className="text-xs text-muted-foreground">vs</span>
        {team(m.b, m.winner === "B")}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span className="tabular-nums">{formatDateDisplay(m.date)}</span>
        {m.score && (
          <span className="tabular-nums text-foreground">
            {m.score[0]}-{m.score[1]}
          </span>
        )}
        {fav !== null && (
          <span>
            {favSide ? `Favourite ${pct(fav)}` : "Called 50-50"}
            {isUpset(m) && <span className="ml-1 font-semibold text-foreground">Upset</span>}
          </span>
        )}
        {sizes && <span>{sizes}</span>}
      </div>
    </>
  )
  return (
    <li className="border-t py-2 first:border-t-0">
      {m.gameId ? (
        <a className="block rounded-md hover:bg-muted/50 focus-visible:outline-2" href={`#/games/game/${encodeURIComponent(m.gameId)}`}>
          {body}
        </a>
      ) : (
        body
      )}
    </li>
  )
}

export function EvenTeamsCard({ state }: { state: PooleanState }) {
  const lists = useMemo(() => evenLists(state), [state])
  const [view, setView] = useState<View>("even")
  // First names, unless two players share one (the two Logans), then the full name.
  const name = useMemo(() => {
    const first = (id: string) => playerName(state, id).split(" ")[0]
    const counts = new Map<string, number>()
    for (const p of state.players) counts.set(first(p.id), (counts.get(first(p.id)) ?? 0) + 1)
    return (id: string) => ((counts.get(first(id)) ?? 0) > 1 ? playerName(state, id) : first(id))
  }, [state])
  if (lists.called === 0 && lists.scored === 0) return null
  const v = VIEWS.find((x) => x.key === view)!
  const rows = lists[view]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scale className="size-4" aria-hidden /> How even were the teams?
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Hint text={<>
          Every result on record, judged by the pre-game call (each team's chance from earlier nights only) and, where there is one, the final
          score. The favourite won {lists.favWon} of {lists.favCalls} called games.
        </>} />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which list">
          {VIEWS.map((x) => (
            <Button
              key={x.key}
              size="sm"
              variant="outline"
              aria-pressed={x.key === view}
              className={x.key === view ? "border-foreground bg-muted font-semibold" : undefined}
              onClick={() => setView(x.key)}
            >
              {x.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{v.note}</p>
        {rows.length ? (
          <ul>
            {rows.map((m) => (
              <Row key={m.key} m={m} name={name} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nothing here yet.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Winners in bold. {lists.scored} of the results have a final score; the old site's results do not. Every result counts here, whatever
          the filters.
        </p>
      </CardContent>
    </Card>
  )
}
