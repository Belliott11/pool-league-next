import { EmptyState } from "@/components/EmptyState"
import { Hint } from "@/components/Hint"
/* eslint-disable @typescript-eslint/no-explicit-any */
import { SquareGrid } from "@/components/SquareGrid"
import { axis, showTick } from "@/lib/axis"
import {
  PLAY_STYLE_MIN_GP,
  PLAY_STYLE_MIN_PLAYERS,
  computeLeagueZonePointsPerAttempt,
  computePlayerStrengths,
  computeShotMakingAddedOverSeason,
  computeXptsCombos,
  formatDateDisplay,
} from "@/lib/legacy-core"
import type { PooleanState } from "@/lib/types"
import { useWidth } from "@/lib/useWidth"

const STRENGTH_HEAD: Record<string, string> = { "Off Rating/G": "Offense", "Def Rating/G": "Defense", "Assists/G": "Assists", "Rebounds/G": "Boards", "Stocks/G": "Stl + blk" }
const tickText = "fill-muted-foreground text-[10px]"
const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`

/* ---------- Shot-Making Added, cumulative: points scored above what the shots were worth ---------- */
export function ShotMakingAddedChart({ state }: { state: PooleanState }) {
  const [ref, W] = useWidth()
  const { dates, series } = computeShotMakingAddedOverSeason(computeXptsCombos(), computeLeagueZonePointsPerAttempt()) as {
    dates: string[]
    series: Record<string, { date: string; added: number }[]>
  }
  const ids = Object.keys(series).filter((id) => state.players.some((p) => p.id === id))
  if (dates.length === 0 || ids.length === 0) return <EmptyState title="No games logged yet" hint="Log a few games and this trend fills in." />
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? id
  const all = ids.flatMap((id) => series[id].map((p) => p.added))
  const ay = axis(Math.min(0, ...all), Math.max(0, ...all), 6)
  const H = Math.round(Math.max(300, Math.min(W * 0.75, 420)))
  const L = 44
  const R = W < 420 ? 78 : 110
  const T = 18
  const B = 40
  const x = (i: number) => (dates.length === 1 ? (L + W - R) / 2 : L + (i / (dates.length - 1)) * (W - L - R))
  const y = (v: number) => H - B - ((v - ay.lo) / (ay.hi - ay.lo)) * (H - T - B)
  const idx: Record<string, number> = Object.fromEntries(dates.map((d, i) => [d, i]))
  const last = (id: string) => series[id][series[id].length - 1]
  const byEnd = [...ids].sort((a, b) => last(b).added - last(a).added)
  const leader = byEnd[0]
  const trailer = byEnd[byEnd.length - 1]
  const role = (id: string) => (id === leader ? "lead" : id === trailer && last(id).added < 0 ? "down" : "rest")
  const stroke: Record<string, string> = { lead: "stroke-primary", down: "stroke-neg", rest: "stroke-muted-foreground/45" }
  const fill: Record<string, string> = { lead: "fill-primary", down: "fill-neg", rest: "fill-muted-foreground/60" }
  // End labels sit at each line's last value, nudged apart so no two overlap.
  const gap = 14
  const labelY: Record<string, number> = {}
  let prev = -Infinity
  byEnd.forEach((id) => {
    const target = y(last(id).added)
    labelY[id] = Math.max(target, prev + gap)
    prev = labelY[id]
  })
  const order = [...ids].sort((a, b) => ["rest", "down", "lead"].indexOf(role(a)) - ["rest", "down", "lead"].indexOf(role(b)))
  return (
    <div>
      <div ref={ref} className="w-full rounded-xl border bg-card p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cumulative shot-making added by night">
          {ay.ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-foreground/50" : "stroke-border"} />
              <text x={L - 5} y={y(t) + 3} textAnchor="end" className={tickText}>
                {t > 0 ? `+${t}` : t}
              </text>
            </g>
          ))}
          {dates.map((d, i) => (
            <g key={d}>
              <line x1={x(i)} x2={x(i)} y1={T} y2={H - B} className="stroke-border" />
              {showTick(i, dates.length, W - L - R) && (
                <text x={x(i)} y={H - B + 14} textAnchor={i === 0 ? "start" : i === dates.length - 1 ? "end" : "middle"} className={tickText}>
                  {formatDateDisplay(d)}
                </text>
              )}
            </g>
          ))}
          {order.map((id) => {
            const r = role(id)
            const pts = series[id]
            const d = pts.map((p, i) => `${i ? "L" : "M"}${x(idx[p.date])},${y(p.added)}`).join(" ")
            const end = last(id)
            return (
              <g key={id}>
                <path d={d} className={`fill-none ${stroke[r]}`} strokeWidth={r === "rest" ? 1.5 : 2.5} strokeLinejoin="round" />
                {pts.map((p) => (
                  <circle key={p.date} cx={x(idx[p.date])} cy={y(p.added)} r={r === "rest" ? 2.5 : 3.5} className={`${fill[r]} stroke-card`} strokeWidth={1.5}>
                    <title>{`${nameOf(id)}: ${signed(p.added)} as of ${formatDateDisplay(p.date)}`}</title>
                  </circle>
                ))}
                <text x={x(idx[end.date]) + 9} y={labelY[id] + 3} className={`text-[10px] ${r === "rest" ? "fill-muted-foreground" : "fill-foreground font-bold"}`}>
                  {nameOf(id)} {signed(end.added)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-primary" />
          Most points added
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-neg" />
          Most points lost, when below zero
        </span>
      </div>
    </div>
  )
}

/* ---------- Stat Strengths: each player against the league average, stat by stat ---------- */
const STAND_OUT = 0.75

export function PlayStyleClusters({ onOpen }: { onOpen: (id: string) => void }) {
  const rows = computePlayerStrengths() as { player: { id: string; name: string }; gp: number; stats: { label: string; z: number; value: number }[] }[] | null
  if (!rows) {
    return <EmptyState title="Not enough players yet" hint={`Appears once at least ${PLAY_STYLE_MIN_PLAYERS} players have ${PLAY_STYLE_MIN_GP}+ qualifying games.`} />
  }
  const words = (z: number) => (z >= STAND_OUT ? "well above average" : z <= -STAND_OUT ? "well below average" : "near average")
  return (
    <div className="flex flex-col gap-2">
      <SquareGrid
        heads={rows[0].stats.map((s) => ({ key: s.label, text: STRENGTH_HEAD[s.label] ?? s.label, title: s.label }))}
        rows={rows.map((r) => ({
          id: r.player.id, name: r.player.name,
          cells: r.stats.map((s) => ({ key: s.label, text: s.value.toFixed(1).replace("-", "−"), tone: s.z / 1.75, label: `${r.player.name}, ${s.label}: ${s.value.toFixed(1)}, ${words(s.z)}` })),
        }))}
        onOpenPlayer={onOpen}
      />
      <Hint className="text-xs" text={<>A normal-length game's numbers. Blue is above the league average and orange below, darker the further from it. With few games a player's colors can change quickly.</>} />
    </div>
  )
}
