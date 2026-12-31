import { useMemo, useState, type ReactNode } from "react"
import { Dumbbell } from "@/components/Dumbbell"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { playValues, type PlayValue } from "@/lib/epa"
import { signed } from "@/lib/format"
import { labelSpots } from "@/lib/labelSpots"
import { playerName } from "@/lib/players"
import { boards, company, contests, contestWords, missesOut, selfMade, shotMaking, THIN_CHANCES, THIN_CONTESTS, THIN_GAMES, THIN_MISSES, THIN_PLAYS, THIN_SHOTS, ticksIn, type PlayRef } from "@/lib/tableCharts"
import { forPlayer } from "@/lib/pronouns"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"

// Six classic tables redrawn (src/lib/tableCharts.ts, asked 2026-12-31): what shots made on top of their worth, misses out of bounds, shots
// a player made for themselves, how hard they contest, rebounds won against an even share, and who they played with and against. A tap on
// a bar gives its exact numbers and the film.

// On the Player page each sits inside a tab of a panel, so it has no card of its own (`bare`), and that player's row is picked out.
interface CardProps { state: PooleanState; onOpenPlayer?: (id: string) => void; highlight?: string; bare?: boolean }
export const pct = (n: number) => `${Math.round(n * 100)}%`
export const BLUE = "var(--team-a)"
export const GOLD = "var(--team-b)"
export const mix = (n: number) => `color-mix(in oklab, var(--team-a) ${n}%, var(--card))`
export const GREY = "color-mix(in oklab, var(--muted-foreground) 40%, var(--card))"

export function Frame({ title, hint, bare, children }: { title: string; hint: string; bare?: boolean; children: ReactNode }) {
  if (bare) return <div className="flex flex-col gap-3 text-sm"><Hint className="text-sm" text={hint} />{children}</div>
  return (
    <Card data-panel={title}>
      <CardHeader>
        <CardTitle className="font-display">{title}</CardTitle>
        <Hint className="text-sm" text={hint} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">{children}</CardContent>
    </Card>
  )
}

export function Key({ parts }: { parts: { label: string; fill: string }[] }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {parts.map((p) => <span key={p.label} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ background: p.fill }} />{p.label}</span>)}
    </p>
  )
}

interface BarRow { id: string | null; thin: boolean; bar: ReactNode; value: string; under: string; detail: string; plays: PlayRef[] }
// One line a player: the name, the bar, the number. The league's line has nothing to open.
function BarRows({ state, rows, onOpenPlayer, highlight }: { state: PooleanState; rows: BarRow[]; onOpenPlayer?: (id: string) => void; highlight?: string }) {
  return (
    <Lines state={state} onOpenPlayer={onOpenPlayer} rows={rows.map((r) => ({
      ...r, key: r.id ?? "league", name: r.id ? playerName(state, r.id) : "League", detail: r.id ? forPlayer(r.id, r.detail) : r.detail, player: r.id ?? undefined, fixed: !r.id, mine: !!r.id && r.id === highlight,
    }))} />
  )
}

export interface Line { key: string; name: string; bar: ReactNode; value: string; under: string; detail: string; plays: PlayRef[]; thin?: boolean; player?: string; fixed?: boolean; mine?: boolean; more?: ReactNode }
/** Lines of a name, a bar and a number; a tap on one gives its exact numbers and the film. `fixed` lines do not open, `mine` is picked out. */
export function Lines({ state, rows, onOpenPlayer, wide }: { state: PooleanState; rows: Line[]; onOpenPlayer?: (id: string) => void; wide?: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const film = (r: Line): PlayValue[] => {
    const all = new Map(playValues(state, [...new Set(r.plays.map((p) => p.game))]).map((p) => [`${p.gameId}|${p.id}`, p]))
    return r.plays.flatMap((p) => all.get(`${p.game}|${p.event}`) ?? []).filter((p) => p.t !== null)
  }
  return (
    <ul className="flex flex-col divide-y">
      {rows.map((r) => {
        const line = (
          <>
            <span className={cn("shrink-0 font-medium", wide ? "w-24 leading-tight sm:w-32" : "w-16 truncate sm:w-24", r.fixed && !r.mine && "text-muted-foreground")}>{r.name}</span>
            <span aria-hidden className="flex-1">{r.bar}</span>
            <span className="w-20 shrink-0 text-right tabular-nums">
              <span className="block font-semibold">{r.value}</span>
              <span className="block text-xs text-muted-foreground">{r.under}</span>
            </span>
          </>
        )
        const row = "flex min-h-11 w-full items-center gap-2 px-1 text-left"
        if (r.fixed) return <li key={r.key}><div role="img" aria-label={`${r.name === "League" ? "The league" : r.name}: ${r.detail}`} className={row}>{line}</div></li>
        const on = open === r.key
        const plays = on ? film(r) : []
        return (
          <li key={r.key}>
            <button type="button" aria-expanded={on} aria-label={`${r.name}: ${r.detail}`} onClick={() => setOpen(on ? null : r.key)} className={cn(row, r.thin && "italic", (on || r.mine) && "rounded-md bg-muted/60")}>{line}</button>
            {on && (
              <div className="my-1 flex flex-col gap-2 border-l-2 border-primary py-1 pl-3">
                <p>{r.detail} {r.player && onOpenPlayer && !r.mine && <button type="button" className="font-medium text-primary hover:underline" onClick={() => onOpenPlayer(r.player!)}>Open {r.name}</button>}</p>
                {r.more}
                <PlaysToWatch state={state} plays={plays} label={`Watch them (${plays.length})`} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export const splitBar = (r: { parts: number[] }, fills: string[]) => (
  <span className="flex h-5 gap-0.5">
    {r.parts.map((n, i) => (n ? <span key={i} className="rounded-sm" style={{ flexGrow: n, flexBasis: 0, background: fills[i] }} /> : null))}
  </span>
)

export function ShotMakingCard({ state, version, onOpenPlayer, highlight, bare }: CardProps & { version: unknown }) {
  const rows = useMemo(() => shotMaking(state), [state, version]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return null
  const wide = Math.max(1, ...rows.map((r) => Math.abs(r.per)))
  return (
    <Frame title="Shot-making added" bare={bare} hint={`Points every ten shots above or below what those shots are usually worth, going by the spot, the kind of shot and how hard it was contested. Right of the line, a player makes more than the shots should give. Italics are under ${THIN_SHOTS} shots. Tap a bar for the exact numbers.`}>
      <BarRows state={state} onOpenPlayer={onOpenPlayer} highlight={highlight} rows={rows.map((r) => ({
        id: r.id, thin: r.thin, plays: r.plays, value: signed(r.per), under: `${r.shots} shots`,
        detail: `${r.points} points on ${r.shots} shots worth ${r.worth.toFixed(1)}, so ${signed(r.added)} in all.`,
        bar: (
          <span className="relative block h-5">
            <span className="absolute -inset-y-1 left-1/2 w-px bg-muted-foreground" />
            <span className="absolute inset-y-0 rounded-sm" style={{ width: `${(Math.abs(r.per) / wide) * 50}%`, background: r.per >= 0 ? BLUE : GOLD, ...(r.per >= 0 ? { left: "50%" } : { right: "50%" }) }} />
          </span>
        ),
      }))} />
    </Frame>
  )
}

export function MissesOutCard({ state, onOpenPlayer }: CardProps) {
  const rows = useMemo(() => missesOut(state), [state])
  if (!rows.length) return null
  const parts = [{ label: "Went out", fill: BLUE }, { label: "Stayed in", fill: GREY }]
  return (
    <Frame title="Misses out of bounds" hint={`How many of a player's misses go out of bounds, which hands the ball over. Most first. Italics are under ${THIN_MISSES} misses.`}>
      <Key parts={parts} />
      <BarRows state={state} onOpenPlayer={onOpenPlayer} rows={rows.map((r) => ({
        id: r.id, thin: r.thin, plays: r.plays, bar: splitBar(r, parts.map((p) => p.fill)), value: pct(r.share), under: `${r.parts[0]} of ${r.n}`,
        detail: `${r.parts[0]} of ${r.n} misses went out of bounds, ${r.parts[1]} stayed in.`,
      }))} />
    </Frame>
  )
}

export function SelfMadeCard({ state, onOpenPlayer, highlight, bare }: CardProps) {
  const rows = useMemo(() => selfMade(state), [state])
  if (!rows.length) return null
  const parts = [{ label: "Made their own shot", fill: BLUE }, { label: "Lost it trying", fill: GOLD }, { label: "Shot off a pass", fill: GREY }]
  return (
    <Frame title="On their own or off a pass" bare={bare} hint={`What a player did with the ball: a shot they made for themselves, one off a pass, or a turnover nobody stripped from them. The number is how much of it was on their own. Italics are under ${THIN_PLAYS} plays. Tap a bar for what they scored on their own.`}>
      <Key parts={parts} />
      <BarRows state={state} onOpenPlayer={onOpenPlayer} highlight={highlight} rows={rows.map((r) => {
        const own = r.parts[0] + r.parts[1]
        return {
          id: r.id, thin: r.thin, plays: r.plays, bar: splitBar(r, parts.map((p) => p.fill)), value: pct(r.share), under: `${own} of ${r.n}`,
          detail: `${r.parts[0]} of their own shots, ${r.parts[1]} lost trying and ${r.parts[2]} off a pass.${r.each === null ? "" : ` On their own: ${r.points} points, ${r.each.toFixed(2)} a try with the lost balls counted.`}`,
        }
      })} />
    </Frame>
  )
}

export function ContestsCard({ state, onOpenPlayer, highlight, bare }: CardProps) {
  const rows = useMemo(() => contests(state), [state])
  if (!rows.length) return null
  const parts = [{ label: "Heavy", fill: BLUE }, { label: "Medium", fill: mix(65) }, { label: "Light", fill: mix(30) }, { label: "Got beat", fill: GOLD }]
  return (
    <Frame title="How hard they contest" bare={bare} hint={`Every shot a player guarded, by how hard they got to it. The number is how often it was a medium or heavy contest. Italics are under ${THIN_CONTESTS} shots guarded. Tap a bar for the exact numbers.`}>
      <Key parts={parts} />
      <BarRows state={state} onOpenPlayer={onOpenPlayer} highlight={highlight} rows={rows.map((r) => ({
        id: r.id, thin: r.thin, plays: r.plays, bar: splitBar(r, parts.map((p) => p.fill)), value: pct(r.share), under: `${r.parts[0] + r.parts[1]} of ${r.n}`,
        detail: contestWords(r.parts),
      }))} />
    </Frame>
  )
}

export function BoardsCard({ state, onOpenPlayer }: CardProps) {
  const rows = useMemo(() => boards(state), [state])
  if (!rows.length) return null
  return (
    <Frame title="Rebounds won" hint={`How many of the missed shots in their games a player rebounds, against an even share: what they would have if everyone in the water got the same number. Italics are under ${THIN_CHANCES} misses.`}>
      <Dumbbell kind="pct" unit="of the misses in their games" from="An even share" to="What they won" last="Won" onOpenPlayer={onOpenPlayer} rows={rows.map((r) => ({
        id: r.id, name: playerName(state, r.id), from: r.even, to: r.rate, thin: r.thin, right: pct(r.rate), under: `${r.won} of ${r.chances}`,
        label: `${playerName(state, r.id)} won ${r.won} of ${r.chances} rebounds, ${pct(r.rate)} against an even share of ${pct(r.even)}`,
      }))} />
    </Frame>
  )
}

const W = 380
const H = 300
const L = 34
const B = 34
const T = 14
const R = 14
const num = (v: number) => (v < 0 ? `−${-v}` : String(v))

export function CompanyCard({ state, onOpenPlayer }: CardProps) {
  const m = useMemo(() => company(state), [state])
  if (m.rows.length < 4) return null
  const name = (id: string) => playerName(state, id)
  const span = (vs: number[]) => { const lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max(0.4, (hi - lo) * 0.14); return [lo - pad, hi + pad] }
  const [x0, x1] = span(m.rows.map((r) => r.mates))
  const [y0, y1] = span(m.rows.map((r) => r.foes))
  const x = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R)
  const y = (v: number) => T + ((y1 - v) / (y1 - y0)) * (H - T - B)
  const spots = labelSpots(m.rows.map((r) => ({ x: x(r.mates), y: y(r.foes), r: 6, text: name(r.id) })), W - R, H - B, 12)
  const word = "fill-muted-foreground"
  return (
    <Frame title="Who they played with and against" hint={`The average Two-Way a game of a player's teammates across, and of the other team up. Top left had it hardest. The dashed lines are the middle player each way. A hollow dot has under ${THIN_GAMES} filmed games.`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Teammates against opponents, Two-Way a game. ${m.rows.map((r) => `${name(r.id)} ${signed(r.mates)} with and ${signed(r.foes)} against`).join(", ")}.`}>
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke="var(--border)" />
        <line x1={x(m.midMates)} x2={x(m.midMates)} y1={T} y2={H - B} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
        <line x1={L} x2={W - R} y1={y(m.midFoes)} y2={y(m.midFoes)} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
        <text x={L + 5} y={T + 13} fontSize={11} className={word}>Hardest</text>
        <text x={W - R - 5} y={H - B - 6} fontSize={11} textAnchor="end" className={word}>Easiest</text>
        <text x={(L + W - R) / 2} y={H - 4} fontSize={11} textAnchor="middle" className={word}>How good their teammates were</text>
        <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11} textAnchor="middle" className={word}>How good the other team was</text>
        {ticksIn(x0, x1).map((v) => <text key={v} x={x(v)} y={H - B + 13} fontSize={10} textAnchor="middle" className={word}>{num(v)}</text>)}
        {ticksIn(y0, y1).map((v) => <text key={v} x={L - 4} y={y(v)} dy="0.35em" fontSize={10} textAnchor="end" className={word}>{num(v)}</text>)}
        {m.rows.map((r, i) => (
          <g key={r.id} onClick={() => onOpenPlayer?.(r.id)} style={{ cursor: onOpenPlayer ? "pointer" : undefined }}>
            <circle cx={x(r.mates)} cy={y(r.foes)} r={6} fill={r.thin ? "var(--card)" : BLUE} stroke={BLUE} strokeWidth={2} />
            <text x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={12} fontWeight={600} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{name(r.id)}</text>
          </g>
        ))}
      </svg>
      <ul className="flex flex-col divide-y">
        {m.rows.map((r) => (
          <li key={r.id}>
            <button type="button" disabled={!onOpenPlayer} onClick={() => onOpenPlayer?.(r.id)} className={cn("flex min-h-11 w-full items-center gap-3 text-left tabular-nums", r.thin && "italic")}>
              <span className="flex-1 font-medium">{name(r.id)}</span>
              <span className="text-muted-foreground">with <b className="text-foreground">{signed(r.mates)}</b></span>
              <span className="w-24 text-right text-muted-foreground">against <b className="text-foreground">{signed(r.foes)}</b></span>
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  )
}
