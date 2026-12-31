import { EmptyState } from "@/components/EmptyState"
/* eslint-disable @typescript-eslint/no-explicit-any */
import { PlayerAvatar } from "@/components/PlayerAvatar"
import {
  HEATMAP_ROW_BOUNDARIES,
  computeHeatmapCells,
  computeLeagueZonePointsPerAttempt,
  computePassingChemistryGrid,
  computeXptsCombos,
  isQualifyingGame,
} from "@/lib/legacy-core"
import { heatFill } from "@/lib/heat"
import type { PooleanState } from "@/lib/types"

function HeatLegend({ mean, unit }: { mean: string; unit: string }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-pos" />
        Above league {unit} ({mean})
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-neg" />
        Below
      </span>
      <span>Darker means a bigger gap and more attempts</span>
    </div>
  )
}

/* ---------- League Shot Heatmap: the half court, cells tinted against the league average ---------- */
export function LeagueHeatmap({ state }: { state: PooleanState }) {
  const shots: any[] = []
  ;(state.games as any[]).filter(isQualifyingGame).forEach((g) =>
    g.scoringEvents.forEach((ev: any) => {
      if ((ev.points === 2 || ev.points === 3) && ev.shotLocation) shots.push(ev)
    }),
  )
  if (shots.length === 0) return <EmptyState title="No shots with a location yet" hint="Mark where each shot was taken when you log a game, and the heat map fills in." />
  const cells = (computeHeatmapCells(shots) as any[]).filter((c) => c.attempts > 0)
  const mean = shots.filter((e) => e.made !== false).length / shots.length
  const W = 300
  const H = 360
  const P = 8
  const X = (v: number) => P + (v / 100) * (W - P * 2)
  const Y = (v: number) => H - P - (v / 100) * (H - P * 2)
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="rounded-xl border bg-card p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="League shot heat map by court zone">
          <rect x={P} y={P} width={W - P * 2} height={H - P * 2} rx={4} className="fill-none stroke-foreground/40" />
          {(HEATMAP_ROW_BOUNDARIES as number[]).slice(1, -1).map((b) => (
            <line key={`r${b}`} x1={P} x2={W - P} y1={Y(b)} y2={Y(b)} className="stroke-border" />
          ))}
          {[1, 2, 3, 4].map((c) => (
            <line key={`c${c}`} x1={X(c * 20)} x2={X(c * 20)} y1={P} y2={H - P} className="stroke-border" />
          ))}
          <circle cx={W / 2} cy={Y(7)} r={5} className="fill-none stroke-foreground/50" strokeWidth={2} />
          {cells.map((c) => {
            const pct = Math.round((c.makes / c.attempts) * 100)
            const cx = X(c.x + c.w / 2)
            const cy = (Y(c.y) + Y(c.y + c.h)) / 2
            return (
              <g key={`${c.x}-${c.y}`}>
                <title>{`${c.makes} of ${c.attempts} made (${pct}%)`}</title>
                <rect
                  x={X(c.x) + 1}
                  y={Y(c.y + c.h) + 1}
                  width={X(c.x + c.w) - X(c.x) - 2}
                  height={Y(c.y) - Y(c.y + c.h) - 2}
                  rx={2}
                  style={{ fill: heatFill(c.makes / c.attempts, mean, 0.35, c.attempts, 8) }}
                />
                <text x={cx} y={cy - 2} textAnchor="middle" className="fill-foreground text-[11px] font-bold">
                  {c.attempts}
                </text>
                <text x={cx} y={cy + 12} textAnchor="middle" className="fill-foreground/70 text-[9px]">
                  {pct}%
                </text>
              </g>
            )
          })}
          <line x1={P} x2={W - P} y1={Y(60)} y2={Y(60)} strokeDasharray="4 3" className="stroke-foreground/50" />
          <text x={W - P - 3} y={Y(60) - 3} textAnchor="end" className="fill-muted-foreground text-[9px] font-semibold">
            3PT
          </text>
        </svg>
      </div>
      <HeatLegend mean={`${Math.round(mean * 100)}% FG`} unit="FG%" />
      <p className="mt-1 text-xs text-muted-foreground">{shots.length} shots plotted. The bold number is attempts.</p>
    </div>
  )
}

/* ---------- Passing Chemistry grid: expected points per pass, tinted against the league average ---------- */
export function PassingChemistryGrid({ onOpen }: { onOpen: (id: string) => void }) {
  const { passers, scorers, cellFor } = computePassingChemistryGrid(computeXptsCombos(), computeLeagueZonePointsPerAttempt()) as unknown as {
    passers: { id: string; name: string }[]
    scorers: { id: string; name: string }[]
    cellFor: (p: string, s: string) => { shots: number; xptsSum: number } | null
  }
  if (passers.length === 0 || scorers.length === 0) return <EmptyState title="No assisted shots yet" hint="Credit a passer when you log a made shot, and the passing map fills in." />
  let sum = 0
  let n = 0
  passers.forEach((p) =>
    scorers.forEach((s) => {
      const c = cellFor(p.id, s.id)
      if (c) {
        sum += c.xptsSum
        n += c.shots
      }
    }),
  )
  const mean = n ? sum / n : 0
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full table-fixed border-separate border-spacing-0.5 text-sm sm:w-auto sm:table-auto">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 w-14 bg-card py-2 text-left text-xs font-medium text-muted-foreground sm:w-auto sm:p-2"><span className="sm:hidden">Passer</span><span className="hidden sm:inline">Passer (down), Scorer (across)</span></th>
              {scorers.map((s) => (
                <th key={s.id} scope="col" className="overflow-hidden py-1 text-center text-[0.65rem] font-semibold sm:w-16 sm:min-w-16 sm:p-1 sm:text-xs">
                  <button type="button" className="hover:underline" onClick={() => onOpen(s.id)}>
                    {s.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {passers.map((p) => (
              <tr key={p.id}>
                <th scope="row" className="sticky left-0 bg-card py-2 text-left text-xs font-semibold sm:p-2 sm:text-sm">
                  <button type="button" className="flex items-center gap-2 hover:underline" onClick={() => onOpen(p.id)}>
                    <span className="hidden sm:inline"><PlayerAvatar id={p.id} name={p.name} size="sm" /></span>
                    {p.name}
                  </button>
                </th>
                {scorers.map((s) => {
                  const c = cellFor(p.id, s.id)
                  if (!c)
                    return (
                      <td key={s.id} className="h-10" />
                    )
                  const avg = c.xptsSum / c.shots
                  return (
                    <td
                      key={s.id}
                      title={`${p.name} to ${s.name}: ${avg.toFixed(2)} xPTS per pass over ${c.shots} shot${c.shots === 1 ? "" : "s"}`}
                      className="h-10 rounded text-center text-[0.68rem] font-semibold tabular-nums sm:w-16 sm:text-sm"
                      style={{ backgroundColor: heatFill(avg, mean, 0.4, c.shots, 6) }}
                    >
                      {avg.toFixed(2)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HeatLegend mean={`${mean.toFixed(2)} xPTS`} unit="xPTS per pass" />
    </div>
  )
}
