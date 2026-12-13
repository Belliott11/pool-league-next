import { useMemo, useRef, useState } from "react"
import { Award } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { useWho } from "@/lib/identity"
import { useSeenOnce } from "@/lib/seenOnce"
import { cn } from "@/lib/utils"
import { milestoneBook, nextUp, type MGame, type MilestoneBook } from "@/lib/milestones"
import { realSeasonsInOrder } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

// Milestones on the Player page's History tab: every mark reached, newest first, and the nearest ones still ahead (src/lib/milestones.ts).

export function bookOf(state: PooleanState): MilestoneBook {
  const old = realSeasonsInOrder().flatMap((s) => s.games)
  return milestoneBook(state.games as unknown as MGame[], old)
}

// Milestones reached since this phone last opened its owner's page flip in and catch the light once, marked "New". The phone keeps the
// marks it has shown per player (localStorage SEEN); the first visit only takes note, so nothing old is ever shown as new.
const SEEN = "pooleanMilestonesSeen"
const keyOf = (m: { kind: string; value: number; date: string }) => `${m.kind}${m.value}${m.date}`

function useFresh(pid: string, keys: string[], own: boolean): Set<string> {
  const [fresh] = useState(() => {
    if (!own) return new Set<string>()
    try {
      const all = JSON.parse(localStorage.getItem(SEEN) ?? "{}") as Record<string, string[]>
      const before = all[pid]
      all[pid] = keys
      localStorage.setItem(SEEN, JSON.stringify(all))
      return before ? new Set(keys.filter((k) => !before.includes(k))) : new Set<string>()
    } catch {
      return new Set<string>()
    }
  })
  return fresh
}

export function PlayerMilestones({ state, pid }: { state: PooleanState; pid: string }) {
  const book = useMemo(() => bookOf(state), [state])
  const got = [...(book.byPlayer.get(pid) ?? [])].reverse()
  const ahead = nextUp(book, pid)
  const own = useWho() === pid
  const fresh = useFresh(pid, got.map(keyOf), own)
  const list = useRef<HTMLUListElement>(null)
  const { armed, seen } = useSeenOnce(list, 0.2)
  if (!got.length && !ahead.length) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <Award aria-hidden className="size-4" /> Milestones
        </CardTitle>
        <p className="text-sm text-muted-foreground">Career marks, win streaks and single-game firsts, from every result on record.</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {ahead.length > 0 && (
          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-semibold text-muted-foreground">Next up</h4>
            {ahead.map((a) => (
              <div key={a.label} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{a.label}</span>
                  <span className="text-muted-foreground tabular-nums">{a.left}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((1 - a.share) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
        {got.length > 0 && (
          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-semibold text-muted-foreground">Reached ({got.length})</h4>
            <ul ref={list} className="flex flex-wrap gap-1.5">
              {got.map((m) => {
                const isNew = fresh.has(keyOf(m))
                const order = [...fresh].indexOf(keyOf(m))
                return (
                <li
                  key={keyOf(m)}
                  className={cn("rounded-md border px-2.5 py-1 text-xs", isNew && "border-primary", isNew && armed && !seen && "opacity-0", isNew && seen && "anim-badge anim-sheen")}
                  style={isNew ? ({ "--i": order } as React.CSSProperties) : undefined}
                >
                  {isNew && <span className="mr-1 rounded bg-primary px-1 font-semibold text-primary-foreground">New</span>}
                  <span className="font-semibold">{m.label}</span> <span className="text-muted-foreground">{formatDateDisplay(m.date)}</span>
                </li>
                )
              })}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
