import { useMemo } from "react"
import { glanceOf, type Glance } from "@/lib/nightGlance"
import { TEAM } from "@/lib/teamColors"
import type { Game, PooleanState } from "@/lib/types"

// Every game of a night at a glance (asked 2026-12-21): on the night recap, a small win-chance line for each game side by side (Team A's
// chance after every basket, from the Odds tab's own timeline), the final, and the comeback or lead changes when there were any. A tap opens
// the game.

const W = 160
const H = 64

function Mini({ gl }: { gl: Glance }) {
  const d = gl.points.map(([x, p], i) => `${i ? "L" : "M"}${(x * W).toFixed(1)},${((1 - p) * H).toFixed(1)}`).join(" ")
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full" preserveAspectRatio="none" aria-hidden>
      <rect x={0} y={0} width={W} height={H / 2} fill="var(--team-a)" fillOpacity={0.06} />
      <rect x={0} y={H / 2} width={W} height={H / 2} fill="var(--team-b)" fillOpacity={0.06} />
      <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="var(--border)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="var(--foreground)" strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function NightGlance({ state, ids, onOpenGame }: { state: PooleanState; ids: string[]; onOpenGame: (id: string) => void }) {
  const list = useMemo(() => ids.map((id) => state.games.find((g) => g.id === id)).filter((g): g is Game => !!g).map((g) => glanceOf(state, g)).filter((x): x is Glance => !!x), [state, ids])
  if (list.length < 2) return null
  return (
    <section className="flex flex-col gap-2" aria-label="Every game at a glance">
      <h3 className="font-display text-lg font-bold">Every game at a glance</h3>
      <p className="text-xs text-muted-foreground">Team A's chance after every basket: above the dashed line Team A was ahead on the odds, below it Team B.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map((gl, i) => (
          <button key={gl.game.id} type="button" onClick={() => onOpenGame(gl.game.id)} className="flex min-h-11 flex-col gap-1 rounded-xl border bg-card p-2 text-left active:scale-[0.99]"
            aria-label={`Game ${i + 1}: ${gl.a} to ${gl.b}${gl.comeback !== null ? `, came back from ${Math.round(gl.comeback * 100)}%` : ""}`}>
            <span className="flex items-baseline justify-between text-xs text-muted-foreground">
              <span>Game {i + 1}</span>
              <span className="text-sm font-bold tabular-nums"><span className={TEAM.A.text}>{gl.a}</span>-<span className={TEAM.B.text}>{gl.b}</span></span>
            </span>
            <Mini gl={gl} />
            <span className="text-xs text-muted-foreground">
              {gl.comeback !== null ? `Came back from ${Math.round(gl.comeback * 100)}%` : gl.changes > 0 ? `${gl.changes} lead change${gl.changes > 1 ? "s" : ""}` : "Led all the way"}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
