import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { computeLeaderboard } from "@/lib/legacy-core"
import { MIN_GAMES, MIN_SHOTS, TRAITS } from "@/lib/nbaComps"
import type { BoardRow } from "@/lib/scouting"
import { playerShapes, shapeWords, SHORT, type Shape } from "@/lib/playerShape"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// Player shape (src/lib/playerShape.ts): a radar of the eight "Plays like" traits, the league average as the dashed ring. On the Player
// page's Overview, and on Settle it with both players drawn over each other.

const VW = 430
const VH = 330
const CX = VW / 2
const CY = VH / 2
const R = 108
const point = (i: number, v: number) => {
  const a = (Math.PI * 2 * i) / TRAITS.length - Math.PI / 2
  const r = (R * (Math.max(-1, Math.min(1, v)) + 1)) / 2
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const
}
const poly = (s: Shape) => TRAITS.map((t, i) => point(i, s[t]).join(",")).join(" ")

export function Radar({ shapes, label }: { shapes: { s: Shape; color: string; name: string }[]; label: string }) {
  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={label} className="mx-auto w-full max-w-md">
      {[1, 0.5, -0.5].map((v) => (
        <polygon key={v} points={TRAITS.map((_, i) => point(i, v).join(",")).join(" ")} fill="none" stroke="var(--border)" strokeWidth={1} />
      ))}
      <polygon points={TRAITS.map((_, i) => point(i, 0).join(",")).join(" ")} fill="none" stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeWidth={1.2} />
      {TRAITS.map((_, i) => {
        const [x, y] = point(i, 1)
        return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--border)" strokeWidth={1} />
      })}
      {shapes.map((sh) => (
        <g key={sh.name}>
          <polygon points={poly(sh.s)} fill={sh.color} fillOpacity={0.18} stroke={sh.color} strokeWidth={2.2} strokeLinejoin="round" />
          {TRAITS.map((t, i) => {
            const [x, y] = point(i, sh.s[t])
            return <circle key={t} cx={x} cy={y} r={3.2} fill={sh.color} />
          })}
        </g>
      ))}
      {TRAITS.map((t, i) => {
        const a = (Math.PI * 2 * i) / TRAITS.length - Math.PI / 2
        const x = CX + (R + 14) * Math.cos(a)
        const y = CY + (R + 14) * Math.sin(a)
        const anchor = Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end"
        return (
          <text key={t} x={x} y={y} dy="0.35em" textAnchor={anchor} fontSize={13} fontWeight={600} className="fill-foreground">{SHORT[t]}</text>
        )
      })}
    </svg>
  )
}

export function PlayerShapeCard({ state, pid, other }: { state: PooleanState; pid: string; other?: string }) {
  const shapes = useMemo(() => playerShapes(state, computeLeaderboard() as BoardRow[]), [state])
  const a = shapes.get(pid)
  const b = other ? shapes.get(other) : undefined
  if (!a || (other && !b)) return null
  const name = playerName(state, pid)
  const w = shapeWords(a)
  const list = [{ s: a, color: "var(--team-a)", name }]
  if (b && other) list.push({ s: b, color: "var(--team-b)", name: playerName(state, other) })
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{b ? "Their shapes" : `${name}'s shape`}</CardTitle>
        <Hint className="text-sm" text={<>
          The eight traits behind Plays like, each against this league: the dashed ring is the league average, further out is more of it. Style,
          not volume, so a quiet player can still have a big shape. Needs {MIN_GAMES} filmed games and {MIN_SHOTS} shots.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        <Radar shapes={list} label={`${name}'s traits against the league${b ? ` and ${list[1].name}'s` : ""}`} />
        {b ? (
          <div className="flex flex-wrap justify-center gap-4 text-xs">
            {list.map((x) => (
              <span key={x.name} className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full" style={{ background: x.color }} />{x.name}</span>
            ))}
          </div>
        ) : (
          <p>
            {w.best.length ? <>{name} {w.best.join(" and ")}</> : <>{name} sits close to the league average everywhere</>}
            {w.worst ? <>, and {w.worst}.</> : "."}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
