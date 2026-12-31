import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { flowGraph, flowShares, tripFlow, type Flow, type Tone } from "@/lib/tripFlow"
import type { PooleanState } from "@/lib/types"

// Where a trip goes (src/lib/tripFlow.ts): a flow chart from every trip to how it ended. On the Stats page's and the Player page's Winning
// tabs. Bands are coloured by what they mean: made in the better colour, lost balls in the worse one, a kept miss neutral.

// Each part is a tinted box with its name and count inside, and the bands run only between boxes, so no label sits on a band (2026-12-31).
const W = 384
const GAP = 12
const COLS = [0, 90, 192, 322]
const BOX = [62, 70, 92, 62]
const SLOT = 34 // room each node's label needs, so small nodes do not overlap
const MIN_TRIPS = 20


const fill: Record<Tone, string> = { pos: "var(--pos)", neg: "var(--neg)", mid: "var(--foreground)", base: "var(--muted-foreground)" }

function Chart({ f, label }: { f: Flow; label: string }) {
  const { nodes, links } = useMemo(() => flowGraph(f), [f])
  const scale = 220 / Math.max(1, f.trips)
  const pos = new Map<string, { x: number; y: number; w: number; h: number; outY: number; inY: number }>()
  let height = 0
  for (const col of [0, 1, 2, 3]) {
    let y = 0
    // The after column starts level with the kept node it comes from.
    if (col === 3) y = pos.get("kept")?.y ?? 0
    for (const n of nodes.filter((x) => x.col === col)) {
      const band = n.value * scale
      const h = Math.max(band, SLOT)
      const start = y + (h - band) / 2 // a part smaller than its label has its bands in the middle of the box
      pos.set(n.key, { x: COLS[col], y, w: BOX[col], h, outY: start, inY: start })
      y += h + GAP
      height = Math.max(height, y)
    }
  }
  const H = height + 4
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full" style={{ maxHeight: 420 }}>
      {links.map((l) => {
        const a = pos.get(l.from)!
        const b = pos.get(l.to)!
        const h = l.value * scale
        const y0 = a.outY
        const y1 = b.inY
        a.outY += h
        b.inY += h
        const x0 = a.x + a.w
        const x1 = b.x
        const mx = (x0 + x1) / 2
        const d = `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1} L${x1},${y1 + h} C${mx},${y1 + h} ${mx},${y0 + h} ${x0},${y0 + h} Z`
        return <path key={`${l.from}-${l.to}`} d={d} fill={fill[l.tone]} fillOpacity={0.28} />
      })}
      {nodes.map((n) => {
        const p = pos.get(n.key)!
        const share = Math.round((n.value / Math.max(1, f.trips)) * 100)
        const mid = p.x + p.w / 2
        const cy = p.y + p.h / 2
        return (
          <g key={n.key}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={5} style={{ fill: `color-mix(in srgb, ${fill[n.tone]} 24%, var(--card))` }} />
            <text x={mid} y={cy - 2} textAnchor="middle" fontSize={12.5} fontWeight={600} className="fill-foreground">{n.label}</text>
            <text x={mid} y={cy + 12} textAnchor="middle" fontSize={11.5} className="fill-foreground tabular-nums">{n.value} · {share}%</text>
          </g>
        )
      })}
    </svg>
  )
}

const pct = (x: number) => `${Math.round(x * 100)}%`

export function TripFlowCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const league = useMemo(() => tripFlow(state), [state])
  const mine = useMemo(() => (pid ? tripFlow(state, pid) : null), [state, pid])
  const f = mine ?? league
  if (league.trips < MIN_TRIPS || (mine && mine.trips < 8)) return null
  const L = flowShares(league)
  const M = mine ? flowShares(mine) : null
  const name = pid ? playerName(state, pid) : ""
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `Where ${name}'s trips go` : "Where a trip goes"}</CardTitle>
        <Hint className="text-sm" text={<>
          Every trip from its first ending, a 2, a 3 or a live-ball turnover, to what that shot did, and for a miss the team kept, whether the
          trip still scored. Percentages are of all trips. {pid ? "These are the trips they ended first, with their shot or their turnover." : ""}
          Filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Chart f={f} label={`${f.trips} trips: ${pct(flowShares(f).made)} made on the first shot, ${pct(flowShares(f).tov)} turnovers, ${pct(flowShares(f).out)} missed out of bounds`} />
        {M ? (
          <p>
            {name}'s trips score {M.perTrip.toFixed(2)} points each against the league's {L.perTrip.toFixed(2)}: {pct(M.made)} made on the first
            shot (league {pct(L.made)}), {pct(M.out)} missed out of bounds ({pct(L.out)}) and {pct(M.tov)} turnovers ({pct(L.tov)}).
          </p>
        ) : (
          <p>
            A trip is worth {L.perTrip.toFixed(2)} points. {pct(L.made)} end in a make on the first shot, while {pct(L.tov)} end in a turnover and{" "}
            {pct(L.out)} in a miss out of bounds. Of {league.starts.three} 3s, {league.ends.three.out} went out of bounds.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
