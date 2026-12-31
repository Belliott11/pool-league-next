import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { timelineOf } from "@/lib/oddsTimeline"
import { pointsRun, pointsRunWords } from "@/lib/pointsRun"
import { playerName } from "@/lib/players"
import { TEAM } from "@/lib/teamColors"
import { cn } from "@/lib/utils"
import type { Game, PooleanState } from "@/lib/types"

// How the points piled up (src/lib/pointsRun.ts), on the game page's Shots tab: every scorer's points climbing basket by basket, blue for
// Team A and gold for Team B, teammates told apart by their dashes. Tap a name to pick out a line. Works for a game with only live baskets.

const W = 400, H = 230, L = 24, R = 92, T = 12, B = 22
export const DASHES = [undefined, "7 4", "2 4", "10 3 2 3", "1 3"]

export function PointsRun({ state, game }: { state: PooleanState; game: Game }) {
  const r = useMemo(() => pointsRun(timelineOf(state, game).steps), [state, game])
  const [picked, setPicked] = useState<string | null>(null)
  if (!r) return <p className="text-sm text-muted-foreground">Needs a few baskets logged.</p>
  const name = (id: string) => playerName(state, id)
  const top = Math.max(4, r.lines[0].total)
  const x = (i: number) => L + (i / r.n) * (W - L - R)
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  // From the basket before their first points, so nobody's line lies along zero over everyone else's.
  const path = (v: number[]) => { const from = v.findIndex((p) => p > 0) - 1; return v.slice(from).map((p, k) => { const i = from + k; return k ? `L${x(i).toFixed(1)},${y(v[i - 1]).toFixed(1)} L${x(i).toFixed(1)},${y(p).toFixed(1)}` : `M${x(i).toFixed(1)},${y(p)}` }).join(" ") }
  const dash = new Map(r.lines.map((l) => [l.id, DASHES[r.lines.filter((m) => m.side === l.side).indexOf(l) % DASHES.length]]))
  const color = (side: "A" | "B") => (side === "A" ? "var(--team-a)" : "var(--team-b)")
  const ends = r.lines.map((l) => ({ l, y: y(l.total) }))
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14)
  for (let i = ends.length - 1, floor = H - 8; i >= 0 && ends[i].y > floor; i--, floor -= 14) ends[i].y = floor
  const step = top > 10 ? 5 : 2
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>{pointsRunWords(r, name).join(" ")}</p>
      <Hint text="Each line is one player's points, up a step for every basket. The bottom counts the game's baskets, not minutes. Teammates share a color and differ by their dashes. Tap a name to pick out a line." />
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-xl" aria-label={`Points by basket: ${r.lines.map((l) => `${name(l.id)} ${l.total}`).join(", ")}`}>
        {Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" /><text x={L - 5} y={y(v)} dy="0.35em" fontSize={11} textAnchor="end" className="fill-muted-foreground">{v}</text></g>
        ))}
        <text x={L} y={H - 4} fontSize={11} className="fill-muted-foreground">Tip</text>
        <text x={W - R} y={H - 4} fontSize={11} textAnchor="end" className="fill-muted-foreground">Basket {r.n}</text>
        {r.lines.map((l) => <path key={l.id} d={path(l.line)} fill="none" stroke={color(l.side)} strokeOpacity={picked && picked !== l.id ? 0.35 : 1} strokeWidth={picked === l.id ? 4 : 2.2} strokeDasharray={dash.get(l.id)} strokeLinejoin="round" />)}
        {ends.map(({ l, y: at }) => <text key={l.id} x={W - R + 6} y={at} dy="0.35em" fontSize={12} fontWeight={picked === l.id ? 800 : 600} className={l.side === "A" ? "fill-team-a" : "fill-team-b"}>{name(l.id).split(" ")[0]} {l.total}</text>)}
      </svg>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pick out a line">
        {r.lines.map((l) => (
          <button key={l.id} type="button" aria-pressed={picked === l.id} onClick={() => setPicked(picked === l.id ? null : l.id)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-xs", picked === l.id ? "border-foreground font-semibold" : "border-border")}>
            <svg aria-hidden width={24} height={4}><line x1={0} x2={24} y1={2} y2={2} stroke={color(l.side)} strokeWidth={3} strokeDasharray={dash.get(l.id)} /></svg>
            <span className={TEAM[l.side].text}>{name(l.id)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
