import { labelSpots } from "@/lib/labelSpots"
import type { QualityRow } from "@/lib/shotQuality"

// Shot choice across and shot making up, zero in the middle (asked 2026-12-31): the corners are the four kinds of shooter.

const W = 380, H = 300, P = 30

export function ShotQualityMap({ rows, highlight, onOpenPlayer }: { rows: QualityRow[]; highlight?: string; onOpenPlayer?: (id: string) => void }) {
  const rx = Math.max(0.5, ...rows.map((r) => Math.abs(r.choice))) * 1.25
  const ry = Math.max(0.5, ...rows.map((r) => Math.abs(r.making))) * 1.2
  const x = (v: number) => W / 2 + (v / rx) * (W / 2 - P)
  const y = (v: number) => H / 2 - (v / ry) * (H / 2 - P)
  const dots = [...rows].sort((a, b) => Number(b.id === highlight) - Number(a.id === highlight))
  const spots = labelSpots(dots.map((d) => ({ x: x(d.choice), y: y(d.making), r: 7, text: d.name })), W, H, 12)
  const grey = "fill-muted-foreground"
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Points a game from shot choice and from shot making. ${rows.map((r) => `${r.name} ${r.choice.toFixed(1)} and ${r.making.toFixed(1)}`).join(", ")}.`}>
      <line x1={P / 2} x2={W - P / 2} y1={H / 2} y2={H / 2} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
      <line x1={W / 2} x2={W / 2} y1={P / 2} y2={H - P / 2} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
      <text x={W - 6} y={14} fontSize={11} textAnchor="end" className={grey}>Good shots, makes them</text>
      <text x={6} y={14} fontSize={11} className={grey}>Tough shots, makes them</text>
      <text x={W - 6} y={H - 6} fontSize={11} textAnchor="end" className={grey}>Good shots, misses them</text>
      <text x={6} y={H - 6} fontSize={11} className={grey}>Tough shots, misses them</text>
      {dots.map((d, i) => (
        <g key={d.id} onClick={() => onOpenPlayer?.(d.id)} style={{ cursor: onOpenPlayer ? "pointer" : undefined }}>
          <circle cx={x(d.choice)} cy={y(d.making)} r={6} fill={d.thin ? "var(--card)" : d.id === highlight ? "var(--team-b)" : "var(--team-a)"} stroke={d.thin ? (d.id === highlight ? "var(--team-b)" : "var(--team-a)") : "var(--card)"} strokeWidth={2} />
          <text x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={12} fontWeight={600} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{d.name}</text>
        </g>
      ))}
    </svg>
  )
}
