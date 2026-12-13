import { useEffect, useState } from "react"

// The ball in "Replay the game" (GameReplay.tsx): from the spot it was shot from to the team's rim, high in the middle (the court is seen
// from above, so height shows as the ball growing and its shadow falling behind). A make drops through with a ring off the rim; a miss
// bounces off the rim back into the court; a miss that went out of bounds bounces off and rolls over the sideline. Nothing moves for
// people who ask for less motion.

export type BallEnd = "make" | "miss" | "out"

const BALL = "#e8743b"

export function ReplayBall({ from, rim, end, ms, color }: { from: { cx: number; cy: number }; rim: { cx: number; cy: number }; end: BallEnd; ms: number; color: string }) {
  const [t, setT] = useState(0)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const v = Math.min(1, (now - t0) / ms)
      setT(v)
      if (v < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ms])
  if (t >= 1) return null
  return <g aria-hidden pointerEvents="none">{frame(from, rim, end, t, color)}</g>
}

const FLY = 0.62 // share of the time in the air
const ease = (v: number) => 1 - (1 - v) ** 2

export function frame(from: { cx: number; cy: number }, rim: { cx: number; cy: number }, end: BallEnd, t: number, color: string) {
  const dist = Math.hypot(rim.cx - from.cx, rim.cy - from.cy)
  if (t < FLY) {
    const v = t / FLY
    const x = from.cx + (rim.cx - from.cx) * v
    const y = from.cy + (rim.cy - from.cy) * v
    const lift = Math.sin(Math.PI * v) * Math.min(28, 6 + dist * 0.12) // how high it is, drawn as an offset from its shadow
    const r = 5 + Math.sin(Math.PI * v) * 2.5
    return (
      <>
        <ellipse cx={x} cy={y} rx={4} ry={2} className="fill-foreground/25" />
        <Ball cx={x} cy={y - lift} r={r} />
      </>
    )
  }
  const v = (t - FLY) / (1 - FLY)
  if (end === "make") {
    return (
      <>
        <circle cx={rim.cx} cy={rim.cy} r={6 + v * 12} fill="none" stroke={color} strokeWidth={2} opacity={1 - v} />
        <Ball cx={rim.cx} cy={rim.cy} r={5 * (1 - v * 0.7)} opacity={1 - v} />
      </>
    )
  }
  // Off the rim, away from the side it came from and back into the court.
  const side = from.cx <= rim.cx ? 1 : -1
  const into = from.cy < rim.cy ? -1 : 1 // the court is on the shooter's side of the rim
  const w = ease(v)
  const x = end === "out" ? rim.cx + side * w * (rim.cx + 20) : rim.cx + side * w * 34
  const y = rim.cy + into * w * (end === "out" ? 40 : 30)
  const hop = Math.sin(Math.PI * Math.min(1, v * 1.6)) * 8
  return (
    <>
      <ellipse cx={x} cy={y} rx={4} ry={2} className="fill-foreground/25" opacity={1 - v} />
      <Ball cx={x} cy={y - hop} r={5} opacity={end === "out" ? 1 - v * v : 1 - v} />
    </>
  )
}

function Ball({ cx, cy, r, opacity = 1 }: { cx: number; cy: number; r: number; opacity?: number }) {
  return (
    <g opacity={opacity}>
      <circle cx={cx} cy={cy} r={r} fill={BALL} stroke="#3b1d0e" strokeWidth={1} />
      <path d={`M${cx - r} ${cy} H${cx + r} M${cx} ${cy - r} V${cy + r}`} stroke="#3b1d0e" strokeWidth={0.8} />
    </g>
  )
}
