import { useEffect, useRef, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { computeLeaderboard } from "@/lib/legacy-core"
import { GUEST, useWho } from "@/lib/identity"
import { axis } from "./charts"

interface Row {
  player: { id: string; name: string }
  twoWayPer25: number
  gp: number
}

// One lane per player, ranked by Two-Way/G. Bars grow from the zero line (aqua above, red
// below), the leader's bar is the screen's one coral mark, and the photo sits at the bar's head.
export function LaneBars({ onOpenPlayer }: { onOpenPlayer: (id: string) => void }) {
  // One-shot reveal: flips to true the first time the card is on screen and never back, so
  // re-renders (toggles) do not replay it. Before that, and without IntersectionObserver or with
  // reduced motion, the chart simply renders in its full resting layout.
  const [played, setPlayed] = useState(false)
  const who = useWho()
  // On phones only the top few lanes show until asked, so the page is not one long scroll.
  const [showAll, setShowAll] = useState(false)
  const PHONE_ROWS = 6
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = card.current
    if (!el || typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setPlayed(true)
        io.disconnect()
      }
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const rows = (computeLeaderboard() as Row[])
    .filter((r) => r.gp > 0)
    .sort((a, b) => b.twoWayPer25 - a.twoWayPer25)
  if (rows.length === 0)
    return (
      <Panel title="Two-Way Ranking">
        <EmptyState title="No ranking yet" hint="Players show up here once they have played a logged game." />
      </Panel>
    )

  // Axis ends and grid lines fall on whole steps, so the vertical lines are evenly spaced.
  const { lo, hi, ticks } = axis(Math.min(0, ...rows.map((r) => r.twoWayPer25)), Math.max(0, ...rows.map((r) => r.twoWayPer25)), 6)
  const span = hi - lo
  const zero = ((0 - lo) / span) * 100
  const pos = (v: number) => ((v - lo) / span) * 100

  return (
    <Panel title="Two-Way Ranking" hint="Offense plus defense per game. Bars above zero are in the better colour, bars below it in the worse one. Click a name for their page.">
      <div ref={card} className="rounded-xl border bg-card p-3">
        <div className="flex items-center gap-3 pb-1 text-[10px] text-muted-foreground">
          <span className="w-16 shrink-0 sm:w-24" />
          <div className="relative h-4 min-w-0 flex-1">
            {ticks.map((t) => (
              <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${pos(t)}%` }}>
                {t}
              </span>
            ))}
          </div>
          <span className="w-10 shrink-0" />
        </div>
        {rows.map((r, i) => {
          const v = r.twoWayPer25
          const left = Math.min(pos(v), zero)
          const width = Math.abs(pos(v) - zero)
          const head = pos(v)
          const anim = played ? { animationDelay: `${i * 40}ms` } : {}
          const color = v >= 0 ? "bg-pos" : "bg-neg"
          return (
            <div key={r.player.id} className={`flex items-center gap-3 border-b border-dashed border-border py-1.5 last:border-b-0 ${i >= PHONE_ROWS && !showAll ? "max-sm:hidden" : ""}`}>
              <button
                type="button"
                className="w-16 shrink-0 truncate text-left text-sm font-semibold hover:underline sm:w-24"
                onClick={() => onOpenPlayer(r.player.id)}
              >
                {r.player.name}
                {who && who !== GUEST && who === r.player.id && <span className="ml-1 text-xs font-medium text-accent">you</span>}
              </button>
              <div className="relative h-8 min-w-0 flex-1">
                {ticks.map((t) => (
                  <span key={t} className={`absolute inset-y-0 w-px ${t === 0 ? "bg-foreground/40" : "bg-border"}`} style={{ left: `${pos(t)}%` }} />
                ))}
                <span
                  className={`absolute top-1/2 h-3 -translate-y-1/2 rounded-full ${color} ${played ? "lane-grow" : ""}`}
                  style={{ left: `${left}%`, width: `${width}%`, "--lane-zero": `${zero}%`, ...anim } as unknown as React.CSSProperties}
                />
                <span
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card ${played ? "lane-head" : ""}`}
                  style={{ left: `clamp(1rem, ${head}%, calc(100% - 1rem))`, "--lane-zero": `clamp(1rem, ${zero}%, calc(100% - 1rem))`, ...anim } as unknown as React.CSSProperties}
                >
                  <PlayerAvatar id={r.player.id} name={r.player.name} size="sm" />
                </span>
              </div>
              <span className="font-display w-10 shrink-0 text-right text-sm font-bold tabular-nums">{v.toFixed(1)}</span>
            </div>
          )
        })}
        {rows.length > PHONE_ROWS && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 w-full rounded-lg border py-2 text-sm font-medium sm:hidden" aria-expanded={showAll}>
            {showAll ? "Show top " + PHONE_ROWS : `Show all ${rows.length}`}
          </button>
        )}
      </div>
    </Panel>
  )
}
