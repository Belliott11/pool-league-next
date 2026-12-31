import { EmptyState } from "@/components/EmptyState"
/* eslint-disable @typescript-eslint/no-explicit-any */
import { computeLeagueTsOverTime, formatDateDisplay, computeQuadrantData, computeVolumeEfficiencyData } from "@/lib/legacy-core"
import { playerThumbUrl } from "@/lib/players"

type Open = (id: string) => void

import { axis, showTick } from "@/lib/axis"
import { useWidth } from "@/lib/useWidth"
export { axis }

const tickText = "fill-muted-foreground text-[10px]"

function PhotoDot({ id, cx, cy, r = 11 }: { id: string; cx: number; cy: number; r?: number }) {
  const photo = playerThumbUrl(id)
  return (
    <>
      <clipPath id={`dot-${id}-${Math.round(cx)}-${Math.round(cy)}`}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <circle cx={cx} cy={cy} r={r} className="fill-primary" />
      {photo && (
        <image href={photo} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#dot-${id}-${Math.round(cx)}-${Math.round(cy)})`} preserveAspectRatio="xMidYMid slice" />
      )}
      <circle cx={cx} cy={cy} r={r} className="fill-none stroke-card" strokeWidth={2} />
    </>
  )
}

function Frame({ children, frameRef }: { children: React.ReactNode; frameRef?: React.Ref<HTMLDivElement> }) {
  return (
    <div ref={frameRef} className="mx-auto w-full max-w-md rounded-xl border bg-card p-2">
      {children}
    </div>
  )
}

/* ---------- Two-Way Quadrant: offense across, defense up; zero lines on the grid ---------- */
export function TwoWayQuadrant({ onOpen }: { onOpen: Open }) {
  const [ref, W] = useWidth()
  const data = computeQuadrantData() as { player: { id: string; name: string }; offRtg: number; defRtg: number }[]
  if (data.length === 0) return <EmptyState title="No games logged yet" hint="Log a game and this chart fills in." />
  const H = Math.round(W * 0.95)
  const PAD = 34
  const m = (vals: number[]) => Math.max(1, ...vals.map(Math.abs)) * 1.1
  const ax = axis(-m(data.map((d) => d.offRtg)), m(data.map((d) => d.offRtg)), 6)
  const ay = axis(-m(data.map((d) => d.defRtg)), m(data.map((d) => d.defRtg)), 6)
  const x = (v: number) => PAD + ((v - ax.lo) / (ax.hi - ax.lo)) * (W - PAD * 2)
  const y = (v: number) => H - PAD - ((v - ay.lo) / (ay.hi - ay.lo)) * (H - PAD * 2)
  return (
    <Frame frameRef={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Offense versus defense rating per player">
        <rect x={x(0)} y={PAD} width={W - PAD - x(0)} height={y(0) - PAD} className="fill-pos/10" />
        {ax.ticks.map((t) => (
          <g key={`x${t}`}>
            <line x1={x(t)} x2={x(t)} y1={PAD} y2={H - PAD} className={t === 0 ? "stroke-foreground/50" : "stroke-border"} />
            <text x={x(t)} y={H - PAD + 13} textAnchor="middle" className={tickText}>{t}</text>
          </g>
        ))}
        {ay.ticks.map((t) => (
          <g key={`y${t}`}>
            <line x1={PAD} x2={W - PAD} y1={y(t)} y2={y(t)} className={t === 0 ? "stroke-foreground/50" : "stroke-border"} />
            <text x={PAD - 5} y={y(t) + 3} textAnchor="end" className={tickText}>{t}</text>
          </g>
        ))}
        <text x={W - PAD - 4} y={PAD + 12} textAnchor="end" className={`${tickText} font-semibold`}>Two-way</text>
        <text x={PAD + 4} y={PAD + 12} className={`${tickText} font-semibold`}>Defender</text>
        <text x={W - PAD - 4} y={H - PAD - 6} textAnchor="end" className={`${tickText} font-semibold`}>Scorer</text>
        <text x={W / 2} y={H - 4} textAnchor="middle" className={tickText}>Off Rating/G</text>
        <text transform={`translate(10 ${H / 2}) rotate(-90)`} textAnchor="middle" className={tickText}>Def Rating/G</text>
        {data.map((d) => (
          <g key={d.player.id} className="cursor-pointer" onClick={() => onOpen(d.player.id)}>
            <title>{`${d.player.name}: ${d.offRtg.toFixed(1)} Off, ${d.defRtg.toFixed(1)} Def`}</title>
            <PhotoDot id={d.player.id} cx={x(d.offRtg)} cy={y(d.defRtg)} />
            <text x={x(d.offRtg)} y={y(d.defRtg) - 15} textAnchor="middle" className="fill-foreground text-[10px] font-semibold">
              {d.player.name}
            </text>
          </g>
        ))}
      </svg>
    </Frame>
  )
}

/* ---------- Volume vs. Efficiency: how much each player shoots against how well ---------- */
export function VolumeEfficiency({ onOpen }: { onOpen: Open }) {
  const [ref, W] = useWidth()
  const data = computeVolumeEfficiencyData() as { player: { id: string; name: string }; volume: number; ts: number }[]
  if (data.length === 0) return <EmptyState title="No field goals logged yet" hint="Log shots in a game and this chart fills in." />
  const H = Math.round(W * 0.85)
  const L = 44
  const R = 16
  const T = 16
  const B = 38
  const ax = axis(0, Math.max(...data.map((d) => d.volume)) * 1.05, 5)
  // TS% is not capped at 100 for a small sample, so the axis follows the data.
  const ay = axis(Math.max(0, Math.min(...data.map((d) => d.ts)) - 8), Math.max(...data.map((d) => d.ts)) * 1.05, 5)
  const x = (v: number) => L + ((v - ax.lo) / (ax.hi - ax.lo)) * (W - L - R)
  const y = (v: number) => H - B - ((v - ay.lo) / (ay.hi - ay.lo)) * (H - T - B)
  return (
    <Frame frameRef={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Shot volume versus true shooting percentage per player">
        {ax.ticks.map((t) => (
          <g key={`x${t}`}>
            <line x1={x(t)} x2={x(t)} y1={T} y2={H - B} className="stroke-border" />
            <text x={x(t)} y={H - B + 13} textAnchor="middle" className={tickText}>{t}</text>
          </g>
        ))}
        {ay.ticks.map((t) => (
          <g key={`y${t}`}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-border" />
            <text x={L - 5} y={y(t) + 3} textAnchor="end" className={tickText}>{t}%</text>
          </g>
        ))}
        <line x1={L} x2={L} y1={T} y2={H - B} className="stroke-foreground/50" />
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="stroke-foreground/50" />
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className={tickText}>Field goal attempts per game</text>
        <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" className={tickText}>True shooting %</text>
        {data.map((d) => (
          <g key={d.player.id} className="cursor-pointer" onClick={() => onOpen(d.player.id)}>
            <title>{`${d.player.name}: ${d.volume.toFixed(1)} FGA/G, ${d.ts}% TS`}</title>
            <PhotoDot id={d.player.id} cx={x(d.volume)} cy={y(d.ts)} />
            <text x={x(d.volume)} y={y(d.ts) - 15} textAnchor="middle" className="fill-foreground text-[10px] font-semibold">
              {d.player.name}
            </text>
          </g>
        ))}
      </svg>
    </Frame>
  )
}

/* ---------- League TS% Over Time: one point per night, evenly spaced, on a stepped % scale ---------- */
export function LeagueTsOverTime() {
  const [ref, W] = useWidth()
  const pts = computeLeagueTsOverTime() as { date: string; ts: number }[]
  if (pts.length === 0) return <EmptyState title="No games logged yet" hint="Log a game and this chart fills in." />
  const H = 220
  const L = 44
  const R = 36
  const T = 22
  const B = 40
  const vals = pts.map((p) => p.ts)
  const ay = axis(Math.max(0, Math.min(...vals) - 5), Math.min(100, Math.max(...vals) + 5), 4)
  const x = (i: number) => (pts.length === 1 ? (L + W - R) / 2 : L + (i / (pts.length - 1)) * (W - L - R))
  const y = (v: number) => H - B - ((v - ay.lo) / (ay.hi - ay.lo)) * (H - T - B)
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.ts)}`).join(" ")
  const area = `${line} L${x(pts.length - 1)},${H - B} L${x(0)},${H - B} Z`
  const last = pts.length - 1
  return (
    <div ref={ref} className="w-full rounded-xl border bg-card p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="League true shooting percentage by night">
        {ay.ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-border" />
            <text x={L - 5} y={y(t) + 3} textAnchor="end" className={tickText}>{t}%</text>
          </g>
        ))}
        {pts.map((p, i) => (
          <g key={p.date}>
            <line x1={x(i)} x2={x(i)} y1={T} y2={H - B} className="stroke-border" />
            {showTick(i, pts.length, W - L - R) && (
              <text x={x(i)} y={H - B + 14} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} className={tickText}>{formatDateDisplay(p.date)}</text>
            )}
          </g>
        ))}
        <path d={area} className="fill-pos/15" />
        <path d={line} className="fill-none stroke-pos" strokeWidth={2.5} strokeLinejoin="round" />
        {pts.map((p, i) => (
          <g key={p.date}>
            <title>{`${formatDateDisplay(p.date)}: ${p.ts}% TS`}</title>
            <circle cx={x(i)} cy={y(p.ts)} r={i === last ? 5 : 3.5} className={i === last ? "fill-primary stroke-card" : "fill-pos stroke-card"} strokeWidth={2} />
            {(i === last || i === 0 || pts.length <= 8) && (
              <text x={x(i)} y={y(p.ts) - 9} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} className="fill-foreground text-[11px] font-bold">{p.ts}%</text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}
