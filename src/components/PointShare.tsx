import { useMemo, useState } from "react"
import { forPlayer } from "@/lib/pronouns"
import { Hint } from "@/components/Hint"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import { MIN_GAMES, pointShare, type ShareSide } from "@/lib/pointShare"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Who carried (src/lib/pointShare.ts): each player's share of their team's points against an even split, then every game as two bars cut
// into each player's part. On the Stats page's Shooting tab, and the Player page's with that player picked out and only their games.

const pct = (v: number) => `${Math.round(v * 100)}%`
const pts = (v: number) => `${Math.abs(Math.round(v * 100))} ${v >= 0 ? "over" : "under"}`
const FIRST = 4

function Bar({ s, pid, state }: { s: ShareSide; pid?: string; state: PooleanState }) {
  const base = s.team === "A" ? "var(--team-a)" : "var(--team-b)"
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-5 w-full gap-0.5 overflow-hidden rounded" aria-hidden>
        {s.parts.filter((p) => p.points > 0).map((p, i) => (
          <span key={p.id} style={{ width: `${p.share * 100}%`, background: `color-mix(in oklab, ${base} ${[100, 68, 42][i] ?? 42}%, var(--card))`, outline: p.id === pid ? "2px solid var(--foreground)" : undefined, outlineOffset: -2 }} className="h-full rounded-sm" />
        ))}
      </div>
      <p className="text-xs">
        {s.parts.map((p, i) => <span key={p.id} className={cn(p.id === pid && "font-bold")}>{i ? ", " : ""}{playerName(state, p.id)} {p.points}</span>)}
        <span className="text-muted-foreground"> of {s.points}{s.won && ", won"}</span>
      </p>
    </div>
  )
}

export function PointShareCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const d = useMemo(() => pointShare(state), [state])
  const [all, setAll] = useState(false)
  const me = pid ? d.rows.find((r) => r.id === pid) : undefined
  if (d.rows.length < 3 || (pid && !me)) return null
  const games = pid ? d.games.filter((g) => g.sides.some((s) => s.parts.some((p) => p.id === pid))) : d.games
  const max = Math.max(...d.rows.map((r) => Math.max(r.share, r.even)))
  const top = d.rows[0]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Who carried</CardTitle>
        <Hint className="text-sm" text={<>
          The share of their team's points each player scored. The line on each bar is an even split: a half in 2 on 2, a third in 3 on 3. Then
          each game, both teams cut into who scored what. Players need {MIN_GAMES} filmed games; filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <p>
          {me
            ? <>{playerName(state, me.id)} scored {pct(me.share)} of {forPlayer(me.id, "their")} team's points, {pts(me.over)} an even split, and led or tied for the team lead in {me.led} of {me.games} games. The most was {pct(me.high.share)} on {formatDateDisplay(me.high.date)}.</>
            : <>{playerName(state, top.id)} carried the most: {pct(top.share)} of {forPlayer(top.id, "their")} teams' points, {pts(top.over)} an even split.</>}
        </p>
        <ul className="flex flex-col gap-2">
          {d.rows.map((r) => (
            <li key={r.id} className={cn("grid grid-cols-[5rem_1fr_5.5rem] items-center gap-2", r.id === pid && "font-bold")}>
              {onOpenPlayer && r.id !== pid ? <button type="button" className="min-h-6 truncate text-left hover:underline" onClick={() => onOpenPlayer(r.id)}>{playerName(state, r.id)}</button> : <span className="truncate">{playerName(state, r.id)}</span>}
              <span className="relative h-4 rounded bg-muted" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${(r.share / max) * 100}%`, background: r.over >= 0 ? "var(--team-a)" : "var(--muted-foreground)" }} />
                <span className="absolute -inset-y-0.5 w-0.5 bg-foreground" style={{ left: `calc(${(r.even / max) * 100}% - 1px)` }} />
              </span>
              <span className="text-right text-xs tabular-nums"><b className="text-sm">{pct(r.share)}</b> {r.over >= 0 ? "+" : "-"}{Math.abs(Math.round(r.over * 100))}</span>
            </li>
          ))}
        </ul>
        <ul className="grid gap-4 sm:grid-cols-2">
          {(all ? games : games.slice(0, FIRST)).map((g) => (
            <li key={g.id} className="flex flex-col gap-2">
              <a href={`#/games/game/${encodeURIComponent(g.id)}`} className="inline-flex min-h-6 items-center self-start text-xs font-semibold text-muted-foreground hover:underline">{formatDateDisplay(g.date)}, {g.sides[0].points}-{g.sides[1].points}</a>
              {g.sides.map((s) => <Bar key={s.team} s={s} pid={pid} state={state} />)}
            </li>
          ))}
        </ul>
        {games.length > FIRST && <Button variant="outline" className="min-h-11 self-start" onClick={() => setAll(!all)}>{all ? "Show fewer games" : `Show all ${games.length} games`}</Button>}
      </CardContent>
    </Card>
  )
}
