import { useEffect, useMemo, useRef, useState } from "react"
import { Hint } from "@/components/Hint"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useHeaderHeight } from "@/components/PageTabs"
import { WatchTime } from "@/components/WatchTime"
import { useSeenOnce } from "@/lib/seenOnce"
import { bigSwings, biggestWhatIfs, timelineOf, type OddsStep, type OddsTimeline, type WhatIf } from "@/lib/oddsTimeline"
import { playerName } from "@/lib/players"
import { TEAM } from "@/lib/teamColors"
import { cn } from "@/lib/utils"
import type { Game, PooleanState } from "@/lib/types"

// The game page's Odds tab: Team A's win chance through the game, pinned at the top, and every basket below it with how far it moved the
// odds. Tapping a basket, or the arrows on the chart, moves the marker to it; scrolling only scrolls.

const pct = (p: number) => `${Math.round(p * 100)}%`
const W = 360
const H = 120
const PAD = 8

// The first time the chart is on screen the line draws itself from the tip to the final in DRAW ms, and the game's biggest swings pulse as
// the line passes them. After that, or with motion turned down, it is the chart at rest.
const DRAW = 1600

function Chart({ start, steps, at, teamA, teamB, big }: { start: number; steps: OddsStep[]; at: number; teamA: string; teamB: string; big: Set<number> }) {
  const box = useRef<SVGSVGElement>(null)
  const { armed, seen } = useSeenOnce(box)
  const [drawn, setDrawn] = useState(false)
  const drawing = armed && !drawn
  // In case the animation's end never arrives (a style missing, the page hidden), the chart settles anyway.
  useEffect(() => {
    if (!seen || drawn) return
    const t = setTimeout(() => setDrawn(true), DRAW + 600)
    return () => clearTimeout(t)
  }, [seen, drawn])
  const pts = [start, ...steps.map((s) => s.after)]
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / Math.max(1, pts.length - 1)
  const y = (p: number) => PAD + (1 - p) * (H - 2 * PAD)
  const cur = at + 1 // the point after the active basket (0 is the tip)
  const line = pts.map((p, i) => `${x(i)},${y(p)}`).join(" ")
  return (
    <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="h-24 w-full sm:h-32" role="img" aria-label={`Team A's win chance through the game, from ${pct(start)} at the tip. Basket ${at + 1} of ${steps.length} is marked: ${pct(pts[cur])} after it.`}>
      <text x={PAD} y={PAD + 8} fontSize="9" fill="currentColor" fillOpacity="0.75">Team A ({teamA})</text>
      <text x={PAD} y={H - PAD - 2} fontSize="9" fill="currentColor" fillOpacity="0.75">Team B ({teamB})</text>
      <line x1={PAD} x2={W - PAD} y1={y(0.5)} y2={y(0.5)} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 3" />
      <polyline points={line} fill="none" stroke="var(--color-team-a)" strokeWidth="2" strokeLinejoin="round" strokeOpacity="0.35" />
      {drawing ? (
        seen && (
          <>
            <polyline
              points={line}
              pathLength={1}
              fill="none"
              stroke="var(--color-team-a)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              className="odds-draw"
              style={{ animationDuration: `${DRAW}ms` }}
              onAnimationEnd={() => setDrawn(true)}
            />
            {[...big].map((i) => (
              <circle
                key={i}
                cx={x(i + 1)}
                cy={y(pts[i + 1])}
                r="5"
                fill="none"
                stroke="var(--color-team-a)"
                strokeWidth="2"
                className="odds-pulse"
                style={{ animationDelay: `${Math.round((DRAW * (i + 1)) / Math.max(1, pts.length - 1))}ms`, transformOrigin: `${x(i + 1)}px ${y(pts[i + 1])}px` }}
              />
            ))}
          </>
        )
      ) : (
        <>
          {/* The game so far, up to the marked basket, drawn solid. */}
          <polyline points={pts.slice(0, cur + 1).map((p, i) => `${x(i)},${y(p)}`).join(" ")} fill="none" stroke="var(--color-team-a)" strokeWidth="2.5" strokeLinejoin="round" />
          <line x1={x(cur)} x2={x(cur)} y1={PAD} y2={H - PAD} stroke="currentColor" strokeOpacity="0.3" />
          <circle cx={x(cur)} cy={y(pts[cur])} r="5" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

function Row({ state, game, s, big, active, onPick }: { state: PooleanState; game: Game; s: OddsStep; big: boolean; active: boolean; onPick: () => void }) {
  const forScorer = (p: number) => (s.side === "A" ? p : 1 - p)
  const move = Math.round((forScorer(s.after) - forScorer(s.before)) * 100)
  const who = playerName(state, s.scorerId)
  void game
  return (
    <li data-step={s.index}>
      {/* A tap picks the row. It holds the Watch button, so it is not a button itself. */}
      <div
        aria-current={active ? "step" : undefined}
        onClick={onPick}
        className={cn("flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1 text-left transition-colors", active ? "border-foreground bg-muted" : "border-transparent")}
      >
      <span className={cn("mt-1 size-2.5 shrink-0 rounded-full", TEAM[s.side].dot)} aria-hidden />
      <div className="min-w-0 flex-1">
        <div>
          <span className={cn("font-semibold", TEAM[s.side].text)}>{who}</span> {s.ends ? "wins it with" : "makes"} a {s.points}
          {s.assistId ? <span className="text-muted-foreground">, from {playerName(state, s.assistId)}</span> : null}
          {big && <span className="ml-2 rounded-md border px-1.5 text-xs font-medium">Big swing</span>}
        </div>
        <div className="text-xs text-muted-foreground">
          {s.a}-{s.b}. Team A {pct(s.before)} to {pct(s.after)}
          {s.videoTime !== null && (
            <>
              {" "}
              <WatchTime t={s.videoTime} />
            </>
          )}
        </div>
      </div>
      <span className={cn("shrink-0 font-display text-base tabular-nums", move >= 10 && "font-bold")}>+{move}</span>
      </div>
    </li>
  )
}

export function OddsTimelineCard({ state, game }: { state: PooleanState; game: Game }) {
  const t = useMemo(() => timelineOf(state, game), [game, state])
  const big = useMemo(() => bigSwings(t), [t])
  const [at, setAt] = useState(0)
  const list = useRef<HTMLOListElement>(null)
  const top = useHeaderHeight()
  // The arrows step through the baskets and bring that basket's row into view below the chart.
  const step = (i: number) => {
    setAt(i)
    list.current?.querySelector(`[data-step="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })
  }
  if (!t.steps.length) return <p className="text-sm text-muted-foreground">The odds fill in as baskets are scored.</p>
  const s = t.steps[Math.min(at, t.steps.length - 1)]
  const names = (ids: string[]) => ids.map((id) => playerName(state, id)).join(", ")
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div style={{ top }} className="sticky z-10 -mx-1 rounded-xl border bg-background/95 px-3 py-2 backdrop-blur">
        <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Tip: {pct(t.start)}. To {t.target}.{t.ball ? " Knows who had the ball, so misses and turnovers between baskets count." : ""}
          </span>
          <span className="flex items-center gap-1">
            <Button size="icon" variant="ghost" className="size-7" aria-label="Previous basket" disabled={at === 0} onClick={() => step(at - 1)}>
              <ChevronLeft />
            </Button>
            <span className="font-medium text-foreground tabular-nums">
              {s.a}-{s.b}, Team A {pct(s.after)}
            </span>
            <Button size="icon" variant="ghost" className="size-7" aria-label="Next basket" disabled={at >= t.steps.length - 1} onClick={() => step(at + 1)}>
              <ChevronRight />
            </Button>
          </span>
        </div>
        <Chart start={t.start} steps={t.steps} at={at} teamA={names(game.teamA)} teamB={names(game.teamB)} big={big} />
      </div>
      <ol ref={list} className="flex flex-col gap-1">
        {t.steps.map((step) => (
          <Row key={step.index} state={state} game={game} s={step} big={big.has(step.index)} active={step.index === at} onPick={() => setAt(step.index)} />
        ))}
      </ol>
      <WhatIfs state={state} t={t} />
      <Hint className="text-xs" text={<>
        The live odds from the screen everyone watched: the pre-game read from the nights before, then the race to {t.target} as the baskets came. The number on the right is how many
        points of win chance the basket gave the scoring team. How it works is on the How the numbers work page.
      </>} />
    </div>
  )
}

// What if: the plays whose flip would have moved the odds most. Only the moment right after the play: nobody can know the rest.
function whatIfText(w: WhatIf, name: (id: string) => string): string {
  const at = `at ${w.a}-${w.b}`
  if (w.kind === "made") return `If ${name(w.playerId)}'s ${w.points} ${at} had missed`
  if (w.kind === "miss") return `If ${name(w.playerId)}'s missed ${w.points} ${at} had gone in`
  return `If ${name(w.playerId)} had not turned it over ${at}`
}

function WhatIfs({ state, t }: { state: PooleanState; t: OddsTimeline }) {
  const list = useMemo(() => biggestWhatIfs(t).filter((w) => Math.abs(w.flipped - w.actual) >= 0.02), [t])
  if (!list.length) return null
  const name = (id: string) => playerName(state, id)
  return (
    <section aria-label="What if" className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <h3 className="font-display text-base font-bold">What if</h3>
      <p className="text-xs text-muted-foreground">
        The plays that would have moved the odds most had they gone the other way{t.ball ? ", misses and turnovers included" : ""}. Only the moment right after the play: nobody can say how the rest would have gone.
      </p>
      <ol className="flex flex-col gap-2 text-sm">
        {list.map((w, i) => {
          const move = Math.round(Math.abs(w.flipped - w.actual) * 100)
          return (
            <li key={i} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                {whatIfText(w, name)}:{" "}
                <span className="text-muted-foreground">
                  Team A would have been at {pct(w.flipped)} instead of {pct(w.actual)}
                </span>
                {w.videoTime !== null && (
                  <>
                    {" "}
                    <WatchTime t={w.videoTime} />
                  </>
                )}
              </span>
              <span className="shrink-0 font-display tabular-nums">{move}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
