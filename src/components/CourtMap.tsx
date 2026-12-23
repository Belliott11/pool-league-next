import type { ReactNode } from "react"
import { THREE_LINE } from "@/lib/court"

// The half court the newer maps draw on: the net at the bottom, the 3-point line straight across the pool. Spots are shot-map units
// (0..100 across, 0..100 up from the net).

const W = 200
const H = 160
export const courtX = (x: number, edge = 8) => (Math.max(edge, Math.min(100 - edge, x)) / 100) * W
export const courtY = (y: number) => H - 14 - (Math.max(0, Math.min(100, y)) / 100) * (H - 30)

export function CourtMap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-sm rounded-lg border bg-muted/40" role="img" aria-label={label}>
      <line x1={0} x2={W} y1={courtY(THREE_LINE)} y2={courtY(THREE_LINE)} stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="5 4" />
      <circle cx={courtX(50)} cy={courtY(0)} r="5" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" />
      {children}
    </svg>
  )
}
