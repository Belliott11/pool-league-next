import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { clock, heartbeats, type Heartbeat } from "@/lib/heartbeat"
import { playerName } from "@/lib/players"
import { TEAM } from "@/lib/teamColors"
import type { PooleanState } from "@/lib/types"

// The heartbeat of a game (src/lib/heartbeat.ts): Team A's plays beat up from the line and Team B's down, a basket tall and a miss short, all
// on one clock, with the longest dry spell shaded. On the Stats page's Winning tab after Lead tracker.

const W = 320
const H = 60
const TALL = { three: 27, two: 18, miss: 6, tov: 3 }

function Beats({ g, long }: { g: Heartbeat; long: number }) {
  const x = (t: number) => 2 + (t / long) * (W - 4)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" aria-hidden>
      {g.dry && <rect x={x(g.dry.from)} width={x(g.dry.to) - x(g.dry.from)} y={2} height={H - 4} rx={3} fill="var(--muted)" />}
      <line x1={0} x2={x(g.length)} y1={H / 2} y2={H / 2} stroke="var(--muted-foreground)" strokeWidth={1} />
      {g.beats.map((k) => {
        const h = TALL[k.kind]
        const hit = k.kind === "two" || k.kind === "three"
        return <line key={k.event} x1={x(k.t)} x2={x(k.t)} y1={H / 2} y2={k.side === "A" ? H / 2 - h : H / 2 + h} stroke={hit ? (k.side === "A" ? "var(--team-a)" : "var(--team-b)") : "var(--muted-foreground)"} strokeWidth={hit ? 3 : 1.5} strokeLinecap="round" />
      })}
    </svg>
  )
}

export function HeartbeatCard({ state }: { state: PooleanState }) {
  const list = useMemo(() => heartbeats(state), [state])
  if (list.length < 2) return null
  const long = Math.max(...list.map((g) => g.length))
  const driest = [...list].sort((a, b) => b.dry!.to - b.dry!.from - (a.dry!.to - a.dry!.from))[0]
  const names = (ids: string[]) => ids.map((id) => playerName(state, id)).join(", ")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">The heartbeat of a game</CardTitle>
        <Hint className="text-sm" text={<>
          Every shot and turnover when it happened. Team A beats up and Team B down: the tallest are 3s, then 2s, and a short grey beat is a miss
          or a turnover. The shaded part is the longest stretch without a basket. Every game is on the same clock, and a break in the video counts
          as a minute. Every timed game shows, whatever the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p>The longest dry spell was {clock(driest.dry!.to - driest.dry!.from)} on {formatDateDisplay(driest.date)}: {driest.dry!.misses} misses in a row, both teams.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((g) => {
            const game = state.games.find((x) => x.id === g.id)!
            const note = `${clock(g.length)} of play, ${clock(g.dry!.to - g.dry!.from)} without a basket at worst${g.burst ? `, ${g.burst.baskets} baskets in ${clock(g.burst.to - g.burst.from)} at best` : ""}`
            return (
              <li key={g.id}>
                <a href={`#/games/game/${encodeURIComponent(g.id)}`} aria-label={`${formatDateDisplay(g.date)}, ${names(game.teamA)} ${g.a}, ${names(game.teamB)} ${g.b}. ${note}.`} className="flex w-full flex-col gap-1 rounded-xl border bg-card p-2 text-left active:scale-[0.99] focus-visible:outline-2">
                  <span className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                    <span>{formatDateDisplay(g.date)}</span>
                    <span className="text-sm font-bold tabular-nums"><span className={TEAM.A.text}>{g.a}</span>-<span className={TEAM.B.text}>{g.b}</span></span>
                  </span>
                  <span className={`truncate text-xs ${TEAM.A.text}`}>{names(game.teamA)}</span>
                  <Beats g={g} long={long} />
                  <span className={`truncate text-xs ${TEAM.B.text}`}>{names(game.teamB)}</span>
                  <span className="text-xs text-muted-foreground">{note}</span>
                </a>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
