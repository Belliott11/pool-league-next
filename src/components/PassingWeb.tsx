import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { passWeb } from "@/lib/passWeb"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// The passing web (src/lib/passWeb.ts): players round a circle, a line from passer to scorer for each assisted make, thicker for more. Tap a
// name to see only theirs. On the Stats page's Passing tab, and the Player page's with that player picked.

const S = 360
const C = S / 2
const R = 118

export function PassingWebCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const web = useMemo(() => passWeb(state), [state])
  const [picked, setPicked] = useState<string | null>(null)
  const focus = picked ?? pid ?? null
  if (web.assisted < 8 || web.nodes.length < 4) return null
  const name = (id: string) => playerName(state, id)
  const at = new Map(web.nodes.map((n, i) => {
    const a = (Math.PI * 2 * i) / web.nodes.length - Math.PI / 2
    return [n.id, { x: C + R * Math.cos(a), y: C + R * Math.sin(a), a }]
  }))
  const max = Math.max(...web.edges.map((e) => e.n))
  const most = Math.max(...web.nodes.map((n) => n.assists + n.received))
  const shown = focus ? web.edges.filter((e) => e.from === focus || e.to === focus) : web.edges
  const top = shown.slice(0, 4)
  const mine = focus ? web.nodes.find((n) => n.id === focus) : null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Passing web</CardTitle>
        <Hint className="text-sm" text={<>
          Each line is a passer setting up a scorer, the arrow pointing at the scorer, thicker for more baskets. Bigger dots were in more
          assisted baskets either way. {web.assisted} of {web.made} made 2s and 3s were assisted. Tap a name to see only theirs. Filmed games under
          the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label={`Passing web: ${top.map((e) => `${name(e.from)} to ${name(e.to)} ${e.n}`).join(", ")}`} className="mx-auto w-full max-w-md">
          <defs>
            {["on", "off"].map((k) => (
              <marker key={k} id={`pw-${k}`} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={9} markerHeight={9} markerUnits="userSpaceOnUse" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={k === "on" ? "var(--team-a)" : "var(--chart-5)"} />
              </marker>
            ))}
          </defs>
          {web.edges.map((e) => {
            const a = at.get(e.from)!
            const b = at.get(e.to)!
            const dx = b.x - a.x
            const dy = b.y - a.y
            const len = Math.hypot(dx, dy) || 1
            const ux = dx / len
            const uy = dy / len
            const pad = 16
            const x0 = a.x + ux * pad
            const y0 = a.y + uy * pad
            const x1 = b.x - ux * (pad + 2)
            const y1 = b.y - uy * (pad + 2)
            const cx = (x0 + x1) / 2 - uy * 22
            const cy = (y0 + y1) / 2 + ux * 22
            const on = !focus || e.from === focus || e.to === focus
            return (
              <path
                key={`${e.from}>${e.to}`}
                d={`M${x0},${y0} Q${cx},${cy} ${x1},${y1}`}
                fill="none"
                stroke={focus ? (on ? "var(--team-a)" : "var(--muted-foreground)") : "var(--chart-5)"}
                strokeOpacity={on ? 0.35 + (0.5 * e.n) / max : 0.1}
                strokeWidth={1.2 + (4.5 * e.n) / max}
                strokeLinecap="round"
                markerEnd={on ? `url(#pw-${focus ? "on" : "off"})` : undefined}
              />
            )
          })}
          {web.nodes.map((n) => {
            const p = at.get(n.id)!
            const r = 6 + (8 * (n.assists + n.received)) / most
            const lx = C + (R + 22 + r) * Math.cos(p.a)
            const ly = C + (R + 22 + r) * Math.sin(p.a)
            const anchor = Math.abs(Math.cos(p.a)) < 0.25 ? "middle" : Math.cos(p.a) > 0 ? "start" : "end"
            const on = !focus || n.id === focus || web.edges.some((e) => (e.from === focus && e.to === n.id) || (e.to === focus && e.from === n.id))
            return (
              <g key={n.id} onClick={() => setPicked(picked === n.id ? null : n.id)} style={{ cursor: "pointer" }} opacity={on ? 1 : 0.35}>
                <circle cx={p.x} cy={p.y} r={r} fill={n.id === focus ? "var(--team-a)" : "var(--foreground)"} />
                <text x={lx} y={ly} dy="0.35em" textAnchor={anchor} fontSize={13} fontWeight={600} className="fill-foreground">{name(n.id)}</text>
              </g>
            )
          })}
        </svg>
        <div className="flex flex-wrap gap-1.5">
          {web.nodes.map((n) => (
            <button
              key={n.id}
              type="button"
              aria-pressed={focus === n.id}
              onClick={() => setPicked(picked === n.id ? null : n.id)}
              className={cn("min-h-11 rounded-md border px-3 text-xs", focus === n.id ? "border-foreground font-semibold" : "border-border text-muted-foreground")}
            >
              {name(n.id)}
            </button>
          ))}
        </div>
        <p>
          {mine ? <>{name(mine.id)} set up {mine.assists} and was set up for {mine.received}. </> : null}
          {top.length ? <>Most often: {top.map((e, i) => <span key={i}>{i ? ", " : ""}{name(e.from)} to {name(e.to)} {e.n}</span>)}.</> : <>No assisted baskets yet.</>}
        </p>
      </CardContent>
    </Card>
  )
}
