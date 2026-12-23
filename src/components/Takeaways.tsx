import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playerName } from "@/lib/players"
import { MIN_TAKES, takeaways } from "@/lib/takeaways"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Who took it from whom (src/lib/takeaways.ts): who lost the ball on the left, who took it on the right, a band between them as thick as
// the number of times. Tap a name to see only theirs. On the Stats page's Defense tab, and the Player page's with that player picked.

const W = 380
const LX = 92
const RX = W - 92
const GAP = 9

export function TakeawaysCard({ state, pid }: { state: PooleanState; pid?: string }) {
  const t = useMemo(() => takeaways(state), [state])
  const [picked, setPicked] = useState<string | null>(null)
  const focus = picked ?? pid ?? null
  if (t.total < MIN_TAKES || (pid && ![...t.takers, ...t.losers].some((r) => r.id === pid))) return null
  const name = (id: string) => playerName(state, id)
  const rows = Math.max(t.takers.length, t.losers.length)
  const unit = Math.max(3.4, 250 / t.total)
  const H = t.total * unit + (rows - 1) * GAP + 28
  const stack = (list: { id: string; n: number }[]) => {
    let y = 24 + ((rows - list.length) * GAP) / 2
    return new Map(list.map((r) => { const top = y; y += r.n * unit + GAP; return [r.id, { top, h: r.n * unit, n: r.n }] }))
  }
  const left = stack(t.losers)
  const right = stack(t.takers)
  const usedL = new Map<string, number>()
  const usedR = new Map<string, number>()
  const take = (m: Map<string, number>, id: string, h: number) => { const v = m.get(id) ?? 0; m.set(id, v + h); return v }
  // Bands leave each name in the order they arrive on the other side, so they cross as little as they can.
  const order = (a: typeof t.flows[number], b: typeof t.flows[number]) => left.get(a.from)!.top - left.get(b.from)!.top || right.get(a.to)!.top - right.get(b.to)!.top
  const byL = new Map([...t.flows].sort(order).map((f) => [f, left.get(f.from)!.top + take(usedL, f.from, f.n * unit)]))
  const byR = new Map([...t.flows].sort((a, b) => right.get(a.to)!.top - right.get(b.to)!.top || left.get(a.from)!.top - left.get(b.from)!.top).map((f) => [f, right.get(f.to)!.top + take(usedR, f.to, f.n * unit)]))
  const on = (f: { from: string; to: string }) => !focus || f.from === focus || f.to === focus
  const shown = t.flows.filter(on)
  const people = [...new Set([...t.takers, ...t.losers].map((r) => r.id))].sort((a, b) => name(a).localeCompare(name(b)))
  const took = t.takers.find((r) => r.id === focus)?.n ?? 0
  const lost = t.losers.find((r) => r.id === focus)?.n ?? 0
  const mid = (LX + RX) / 2
  const col = (m: typeof left, x: number, side: "end" | "start") => [...m].map(([id, r]) => (
    <g key={id} onClick={() => setPicked(picked === id ? null : id)} style={{ cursor: "pointer" }}>
      <rect x={x - 4} y={r.top} width={8} height={r.h} rx={2} fill={id === focus ? "var(--team-a)" : "var(--foreground)"} />
      <text x={side === "end" ? x - 10 : x + 10} y={r.top + r.h / 2} dy="0.35em" textAnchor={side} fontSize={12} fontWeight={id === focus ? 700 : 600} className="fill-foreground">
        {side === "end" ? `${name(id)} ${r.n}` : `${r.n} ${name(id)}`}
      </text>
    </g>
  ))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Who took it from whom</CardTitle>
        <Hint className="text-sm" text={<>
          Who lost the ball on the left, who took it on the right, a thicker band for more. A takeaway is a turnover someone forced or a blocked
          shot. {t.total} in filmed games under the Filters, {t.blocks} of them blocks; another {t.unforced} turnovers had nobody credited. Tap a name
          to see only theirs.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Takeaways: ${shown.slice(0, 5).map((f) => `${name(f.to)} from ${name(f.from)} ${f.n}`).join(", ")}`}>
          <text x={LX} y={12} fontSize={11} textAnchor="middle" className="fill-muted-foreground">Lost it</text>
          <text x={RX} y={12} fontSize={11} textAnchor="middle" className="fill-muted-foreground">Took it</text>
          {[...t.flows].sort((a, b) => Number(on(a)) - Number(on(b))).map((f) => {
            const h = f.n * unit
            const a = byL.get(f)!
            const b = byR.get(f)!
            const x0 = LX + 4
            const x1 = RX - 4
            return (
              <path key={`${f.from}>${f.to}`} d={`M${x0},${a} C${mid},${a} ${mid},${b} ${x1},${b} L${x1},${b + h} C${mid},${b + h} ${mid},${a + h} ${x0},${a + h} Z`}
                fill={focus && on(f) ? (f.to === focus ? "var(--pos)" : "var(--neg)") : "var(--muted-foreground)"} fillOpacity={focus ? (on(f) ? 0.65 : 0.1) : 0.2 + Math.min(0.45, f.n * 0.1)} />
            )
          })}
          {col(left, LX, "end")}
          {col(right, RX, "start")}
        </svg>
        <div className="flex flex-wrap gap-1.5">
          {people.map((id) => (
            <button key={id} type="button" aria-pressed={focus === id} onClick={() => setPicked(picked === id ? null : id)}
              className={cn("min-h-11 rounded-md border px-3 text-xs", focus === id ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{name(id)}</button>
          ))}
        </div>
        <p>
          {focus && <>{name(focus)} took it {took} {took === 1 ? "time" : "times"} (blue) and lost it {lost} (orange). </>}
          Most often: {shown.slice(0, 3).map((f, i) => <span key={i}>{i ? ", " : ""}{name(f.to)} from {name(f.from)} {f.n}</span>)}.
        </p>
      </CardContent>
    </Card>
  )
}
