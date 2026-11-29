import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { CalendarRange } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { AVERAGE_PCT, MIN_RESULTS, schedule } from "@/lib/schedule"
import type { PooleanState } from "@/lib/types"

// Strength of schedule: who each player played with and against, and what an average player would have gone in the same games
// (schedule.ts). Toughest schedule first.

const rec = (w: number, l: number) => `${Math.round(w)}-${Math.round(l)}`

export function ScheduleCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer?: (id: string) => void }) {
  const rows = useMemo(() => schedule(state), [state])
  if (rows.length < 3) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarRange className="size-4" aria-hidden /> Strength of schedule
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Hint text={<>
          Who everyone played with and against, by rating, and the record an average player would have had in the same games (same
          teammates, same opponents, same team sizes). Toughest schedule first. Over every result, {MIN_RESULTS}+ games.
        </>} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 pr-2 font-medium">Player</th>
                <th className="px-2 py-1 text-right font-medium">Record</th>
                <th className="px-2 py-1 text-right font-medium">Average player</th>
                <th className="hidden px-2 py-1 text-right font-medium sm:table-cell">Teammates</th>
                <th className="hidden py-1 pl-2 text-right font-medium sm:table-cell">Opponents</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const diff = r.won - r.avgWins
                return (
                  <tr key={r.id} className="border-t">
                    <td className="py-1.5 pr-2">
                      {onOpenPlayer ? (
                        <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer(r.id)}>
                          {playerName(state, r.id)}
                        </button>
                      ) : (
                        <span className="font-medium">{playerName(state, r.id)}</span>
                      )}
                      <div className="text-xs text-muted-foreground sm:hidden">
                        Teammates {r.mates === null ? "none" : Math.round(r.mates)}, opponents {Math.round(r.opps)}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">
                      {r.won}-{r.lost}
                      <div className="text-xs text-muted-foreground">
                        {Math.abs(diff) < 0.5 ? "as expected" : `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)} wins`}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{rec(r.avgWins, r.games - r.avgWins)}</td>
                    <td className="hidden px-2 py-1.5 text-right tabular-nums sm:table-cell">{r.mates === null ? "-" : Math.round(r.mates)}</td>
                    <td className="hidden py-1.5 pl-2 text-right tabular-nums sm:table-cell">{Math.round(r.opps)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <Hint className="text-xs" text={<>
          Teammates and opponents are their average rating (0 to 100, an average player is {AVERAGE_PCT}): the power ranking, with a newcomer's
          own results mixed in until they have a few ranked nights. Ratings are everyone's current ones, so this looks back with what is known
          now. Every result counts here, whatever the filters.
        </>} />
      </CardContent>
    </Card>
  )
}
