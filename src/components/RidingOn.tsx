import { useMemo, useState } from "react"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playValues } from "@/lib/epa"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import { BIG, MIN_PLAYS, ridingOn, type Riding } from "@/lib/ridingOn"
import type { PooleanState } from "@/lib/types"

// What was riding on it (src/lib/ridingOn.ts): a line a player, a dot a play, further right the more it mattered. A dot opens the play. On
// the Stats page's Winning tab after Score map, and on the Player page's with that player first.

const W = 400
const L = 58
const R = 12
const ROW = 34

const what = (k: Riding) => (k.kind === "turnover" ? "a turnover" : `a ${k.kind === "made" ? "made" : "missed"} ${k.points}`)

export function RidingOnCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const rows = useMemo(() => ridingOn(state), [state])
  const [at, setAt] = useState<{ id: string; k: Riding } | null>(null)
  const mine = pid ? rows.filter((r) => r.id === pid) : rows
  if (!mine.length || (!pid && rows.length < 3)) return null
  const hi = Math.max(0.3, ...rows.map((r) => r.top.stake)) * 1.04
  const x = (v: number) => L + (v / hi) * (W - L - R)
  const H = mine.length * ROW + 26
  const pick = at ?? (pid ? { id: pid, k: mine[0].top } : rows.map((r) => ({ id: r.id, k: r.top })).sort((a, b) => b.k.stake - a.k.stake)[0])
  const play = playValues(state, [pick.k.game]).find((p) => p.player === pick.id && p.t === pick.k.t)
  const pct = (v: number) => `${Math.round(v * 100)}%`
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">What was riding on it</CardTitle>
        <Hint className="text-sm" text={<>
          Every shot and live-ball turnover, further right the more it mattered: how far apart their team's win chance was between what happened and
          the other way it could have gone. A blue dot is a basket, a hollow orange one a miss or a turnover. Past the dashed line ({pct(BIG)}) is a big play. Players
          need {MIN_PLAYS} plays. Tap a dot for the play. Filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={mine.map((r) => `${playerName(state, r.id)}: ${r.big} big plays, ${r.good} of them baskets`).join("; ")}>
          <line x1={x(BIG)} x2={x(BIG)} y1={0} y2={H - 22} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
          {[0, 0.1, 0.2, 0.3, 0.4].filter((v) => v <= hi).map((v) => <text key={v} x={x(v)} y={H - 5} fontSize={11} textAnchor="middle" className="fill-muted-foreground">{pct(v)}</text>)}
          {mine.map((r, i) => {
            const cy = i * ROW + ROW / 2
            return (
              <g key={r.id}>
                <line x1={L} x2={W - R} y1={cy} y2={cy} stroke="var(--border)" />
                <text x={L - 8} y={cy} dy="0.35em" fontSize={12} fontWeight={600} textAnchor="end" className="fill-foreground">{playerName(state, r.id).split(" ")[0]}</text>
                {[...r.plays].reverse().map((k, j) => {
                  const good = k.kind === "made"
                  const on = pick.k === k
                  return <circle key={j} cx={x(k.stake)} cy={cy + ((j % 5) - 2) * 4} r={on ? 6 : 4} onClick={() => setAt({ id: r.id, k })} className="cursor-pointer"
                    fill={good ? "var(--pos)" : "var(--card)"} fillOpacity={good ? 0.75 : 1} stroke={on ? "var(--foreground)" : good ? "var(--pos)" : "var(--neg)"} strokeWidth={on ? 2.5 : 1.5} />
                })}
              </g>
            )
          })}
        </svg>
        <p>
          {at ? "" : "The most riding on one play: "}<b>{playerName(state, pick.id)}</b>, {what(pick.k)} at {pick.k.us}-{pick.k.them} on {formatDateDisplay(pick.k.date)}, with {pct(pick.k.stake)} of win chance on it.
          {pid && <> {mine[0].big ? `${mine[0].good} of ${mine[0].big} big ${mine[0].big === 1 ? "play" : "plays"} went in.` : "No big plays yet."}</>}
        </p>
        {play && <PlaysToWatch key={`${pick.k.game}${pick.k.t}`} state={state} plays={[play]} label="Watch it" />}
      </CardContent>
    </Card>
  )
}
