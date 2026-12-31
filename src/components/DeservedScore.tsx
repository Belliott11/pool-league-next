import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { deservedScore } from "@/lib/deservedScore"
import { joinNames, signed } from "@/lib/format"
import { playerName } from "@/lib/players"
import { TEAM } from "@/lib/teamColors"
import { cn } from "@/lib/utils"
import type { Game, PooleanState } from "@/lib/types"

// Deserved score (src/lib/deservedScore.ts), on the game page's Shots tab: the lead shot by shot, as it was and as the shots were worth.

const W = 380, H = 200, L = 26, R = 10, T = 14, B = 22

export function DeservedScore({ state, game }: { state: PooleanState; game: Game }) {
  const d = useMemo(() => deservedScore(state, game), [state, game])
  if (!d) return <p className="text-sm text-muted-foreground">Needs a finished game with every shot logged.</p>
  const name = (ids: string[]) => joinNames(ids.map((id) => playerName(state, id)))
  const won = d.a > d.b ? game.teamA : game.teamB
  const lost = d.a > d.b ? game.teamB : game.teamA
  const real = [0, ...d.steps.map((s) => s.a - s.b)]
  const due = [0, ...d.steps.map((s) => s.xa - s.xb)]
  const reach = Math.max(4, ...[...real, ...due].map(Math.abs))
  const x = (i: number) => L + (i / (real.length - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (v + reach) / (2 * reach)) * (H - T - B)
  const step = (vs: number[]) => vs.map((v, i) => (i ? `L${x(i).toFixed(1)},${y(vs[i - 1]).toFixed(1)} L${x(i).toFixed(1)},${y(v).toFixed(1)}` : `M${x(0)},${y(v)}`)).join(" ")
  const mark = reach >= 10 ? 5 : 2
  const ticks = Array.from({ length: Math.floor(reach / mark) }, (_, i) => (i + 1) * mark).flatMap((v) => [v, -v])
  const gap = Math.abs(d.xa - d.xb)
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="grid grid-cols-2 gap-2 text-center">
        {([["Final score", String(d.a), String(d.b)], ["Deserved", d.xa.toFixed(1), d.xb.toFixed(1)]] as const).map(([t, a, b]) => (
          <div key={t} className="rounded-lg bg-muted/50 p-2">
            <div className="text-xs text-muted-foreground">{t}</div>
            <div className="font-display text-2xl font-bold tabular-nums"><span className={TEAM.A.text}>{a}</span>-<span className={TEAM.B.text}>{b}</span></div>
          </div>
        ))}
      </div>
      <p>
        {d.verdict === "stolen" ? <><b>{name(lost)}</b> had the better shots, worth {gap.toFixed(1)} more, but {name(won)} won by {Math.abs(d.a - d.b)}.</>
          : d.verdict === "earned" ? <><b>{name(won)}</b> won by {Math.abs(d.a - d.b)}, and their shots were worth {gap.toFixed(1)} more.</>
          : <>The two teams' shots were worth about the same, so making them decided it: {name(won)} won by {Math.abs(d.a - d.b)}.</>}
      </p>
      <Hint text="Each shot is worth what the league scores on that kind of shot: its type, how guarded it was and from where. The deserved score adds those up, so a miss on a good look still counts for something and a lucky heave counts for little." />
      <p className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-5 bg-foreground" />The real lead</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-5 border-t-2 border-dashed border-primary" />What the shots were worth</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" aria-label={`The lead after each of ${d.steps.length} shots. It ended ${d.a}-${d.b}; the shots were worth ${d.xa.toFixed(1)}-${d.xb.toFixed(1)}.`}>
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" /><text x={L - 5} y={y(v)} dy="0.35em" fontSize={10} textAnchor="end" className="fill-muted-foreground">{Math.abs(v)}</text></g>)}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" />
        <text x={L + 4} y={T + 2} fontSize={11} className="fill-muted-foreground">Team A ahead</text>
        <text x={L + 4} y={H - B - 4} fontSize={11} className="fill-muted-foreground">Team B ahead</text>
        <text x={L} y={H - 6} fontSize={10} className="fill-muted-foreground">First shot</text>
        <text x={W - R} y={H - 6} fontSize={10} textAnchor="end" className="fill-muted-foreground">Last shot</text>
        <path d={step(due)} fill="none" stroke="var(--primary)" strokeWidth={2} strokeDasharray="5 3" />
        <path d={step(real)} fill="none" stroke="var(--foreground)" strokeWidth={2} />
      </svg>
      <ul className="flex flex-col">
        {d.players.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 border-t py-1.5">
            <span><span className={cn("font-medium", TEAM[p.side].text)}>{playerName(state, p.id)}</span> <span className="text-xs text-muted-foreground">{p.shots} {p.shots === 1 ? "shot" : "shots"} worth {p.worth.toFixed(1)}</span></span>
            <span className="tabular-nums">{p.points} pts <span className={cn("ml-1 font-semibold", p.points >= p.worth ? "text-pos" : "text-neg")}>{signed(p.points - p.worth)}</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}
