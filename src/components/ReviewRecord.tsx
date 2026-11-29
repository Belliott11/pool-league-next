import { Fragment, useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { ChevronDown, ChevronRight, Video } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import { MIN_SETTLED, reviewTally, rightShare, type ReviewCall, type ReviewPlayer } from "@/lib/reviews"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"

// Who calls for a review, and how often they turn out right (Rules page), plus one player's own line (Player page, History tab). A review
// counts once the group watches it back and records "Call stands" or "Overturned" in the Reviews card under the game video.

const pct = (x: number | null) => (x === null ? "-" : `${Math.round(x * 100)}%`)
const gameLink = (id: string) => `#/games/game/${encodeURIComponent(id)}`

function verdictWord(c: ReviewCall) {
  if (c.verdict === "overturned") return <span className="font-semibold text-emerald-700 dark:text-emerald-400">Overturned</span>
  if (c.verdict === "stands") return <span className="font-semibold">Call stood</span>
  return <span className="italic text-muted-foreground">Not watched back yet</span>
}

function Calls({ calls }: { calls: ReviewCall[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {calls.map((c) => (
        <li key={c.id} className="flex flex-col gap-0.5 text-sm">
          <div>
            <span className="tabular-nums text-muted-foreground">{formatDateDisplay(c.date)}: </span>
            {c.note ?? <span className="italic text-muted-foreground">No note</span>}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 text-xs">
            {verdictWord(c)}
            <a className="inline-flex items-center gap-1 underline" href={gameLink(c.gameId)}>
              <Video className="size-3.5" aria-hidden /> Open the game
            </a>
          </div>
        </li>
      ))}
    </ul>
  )
}

function rateCell(p: ReviewPlayer) {
  const r = rightShare(p)
  const thin = p.overturned + p.stood < MIN_SETTLED
  return <span className={cn("tabular-nums", thin && "italic")}>{pct(r)}</span>
}

export function ReviewRecord({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer?: (id: string) => void }) {
  const t = useMemo(() => reviewTally(state.games), [state.games])
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Who calls for a review</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {t.flagged === 0 ? (
          <Hint text={<>
            No reviews yet. Anyone at a game can tap Review that on the live screen and put their name to it. Once the group watches the moment
            back and makes the call under the game video, it shows up here: who stops the game most, and how often they were right.
          </>} />
        ) : (
          <>
            <p>
              {t.flagged} {t.flagged === 1 ? "moment" : "moments"} flagged.{" "}
              {t.settled
                ? `Of the ${t.settled} watched back, ${t.overturned} ${t.overturned === 1 ? "was" : "were"} overturned (${pct(t.overturned / t.settled)}).`
                : "None watched back yet."}
              {t.unsigned > 0 && ` ${t.unsigned} had nobody's name on ${t.unsigned === 1 ? "it" : "them"}.`}
            </p>
            {t.players.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="py-1 pr-2 font-medium">Player</th>
                      <th className="px-2 py-1 text-right font-medium">Flagged</th>
                      <th className="px-2 py-1 text-right font-medium">Overturned</th>
                      <th className="hidden px-2 py-1 text-right font-medium sm:table-cell">Stood</th>
                      <th className="hidden px-2 py-1 text-right font-medium sm:table-cell">Waiting</th>
                      <th className="py-1 pl-2 text-right font-medium">Right</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.players.map((p) => {
                      const isOpen = open === p.id
                      return (
                        <Fragment key={p.id}>
                          <tr className="border-t">
                            <td className="py-1.5 pr-2">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 text-left font-medium"
                                aria-expanded={isOpen}
                                onClick={() => setOpen(isOpen ? null : p.id)}
                              >
                                {isOpen ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                                {playerName(state, p.id)}
                              </button>
                              <div className="text-xs text-muted-foreground sm:hidden">
                                {p.stood} stood{p.waiting ? `, ${p.waiting} waiting` : ""}
                              </div>
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{p.flagged}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{p.overturned}</td>
                            <td className="hidden px-2 py-1.5 text-right tabular-nums sm:table-cell">{p.stood}</td>
                            <td className="hidden px-2 py-1.5 text-right tabular-nums sm:table-cell">{p.waiting}</td>
                            <td className="py-1.5 pl-2 text-right">{rateCell(p)}</td>
                          </tr>
                          {isOpen && (
                            <tr>
                              <td colSpan={6} className="pb-3 pl-6 pt-1">
                                <Calls calls={p.calls} />
                                {onOpenPlayer && (
                                  <button type="button" className="mt-2 text-xs underline" onClick={() => onOpenPlayer(p.id)}>
                                    Open {playerName(state, p.id)}'s page
                                  </button>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Right is the share of their reviews that were overturned once watched back. In italics until {MIN_SETTLED} of theirs have been called.
              Tap a name for their calls.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

// One player's reviews, on their own page. Nothing shows until they have flagged one.
export function PlayerReviews({ state, pid }: { state: PooleanState; pid: string }) {
  const p = useMemo(() => reviewTally(state.games).players.find((x) => x.id === pid), [state.games, pid])
  if (!p) return null
  const name = playerName(state, pid)
  const r = rightShare(p)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reviews {name} called for</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p>
          {p.flagged} {p.flagged === 1 ? "review" : "reviews"}: {p.overturned} overturned, {p.stood} stood
          {p.waiting ? `, ${p.waiting} not watched back yet` : ""}.
          {r !== null && ` Right ${pct(r)} of the time${p.overturned + p.stood < MIN_SETTLED ? ", from very few calls" : ""}.`}
        </p>
        <Calls calls={p.calls} />
      </CardContent>
    </Card>
  )
}
