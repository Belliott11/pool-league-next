import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { labelSpots } from "@/lib/labelSpots"
import { LEAN, lineupLab, MIN_GAMES, PER, THIN, type LabRow } from "@/lib/lineupLab"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Lineup lab (src/lib/lineupLab.ts): a view beside Best trios on the Stats page's Matchups tab, and the groups a player was part of on
// the Player page's Matchups tab. Points scored and allowed per ten trips for every pair or trio on one team, from the filmed games.

const one = (n: number) => n.toFixed(1)
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`

export function LineupLabCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [size, setSize] = useState<2 | 3>(2)
  const lab = useMemo(() => lineupLab(state, size), [state, size])
  const rows = pid ? lab.rows.filter((r) => r.ids.includes(pid)) : lab.rows
  const any = useMemo(() => lineupLab(state, 2).rows.some((r) => !pid || r.ids.includes(pid)), [state, pid])
  if (!any) return null
  const name = (id: string) => playerName(state, id)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `${name(pid)}'s lineups` : "Lineup lab"}</CardTitle>
        <Hint className="text-sm" text={<>
          Points each group scored and allowed per {PER} trips with the ball, from the filmed games they shared on one team (nobody subs, so
          that is every trip). The league scores {one(lab.league)}. Each side leans on the league's rate as if the group had {LEAN} more
          trips, and a group needs {MIN_GAMES} games together; a hollow dot has under {THIN} trips. Tap a dot or a row to pick a group out. Records by wins are in Best trios.
        </>} />
        <div className="flex gap-2 pt-1" role="group" aria-label="Group size">
          {([2, 3] as const).map((s) => (
            <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}
              className={cn("min-h-11 rounded-md border px-3 text-sm", size === s ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>
              {s === 2 ? "Pairs" : "Trios"}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="text-sm">
        {rows.length === 0 ? (
          <p className="text-muted-foreground">No {size === 2 ? "pair" : "trio"} has {MIN_GAMES} filmed games together yet.</p>
        ) : (
          <Groups rows={rows} league={lab.league} name={name} pid={pid} onOpenPlayer={onOpenPlayer} />
        )}
      </CardContent>
    </Card>
  )
}

const W = 380
const H = 300
const L = 34
const B = 34
const T = 16
const R = 16

// Scored across, allowed up the side with fewer at the top, so the best groups sit top right. The best and worst three are named, and the
// one picked; every group is a row underneath.
function Groups({ rows, league, name, pid, onOpenPlayer }: { rows: LabRow[]; league: number; name: (id: string) => string; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [key, setKey] = useState("")
  const id = (r: LabRow) => r.ids.join("|")
  const pick = rows.find((r) => id(r) === key) ?? rows[0]
  const reach = Math.max(1, ...rows.flatMap((r) => [Math.abs(r.off - league), Math.abs(r.def - league)])) * 1.25
  const x = (v: number) => L + ((v - league + reach) / (2 * reach)) * (W - L - R)
  const y = (v: number) => T + ((v - league + reach) / (2 * reach)) * (H - T - B)
  const named = [...new Set([pick, ...rows.slice(0, 3), ...rows.slice(-3)])]
  const say = (r: LabRow) => r.ids.map(name).join(", ")
  const thin = (r: LabRow) => Math.min(r.trips, r.oppTrips) < THIN
  const order = [...named, ...rows.filter((r) => !named.includes(r))]
  const spots = labelSpots(order.map((r) => ({ x: x(r.off), y: y(r.def), r: 6, text: named.includes(r) ? say(r) : "" })), W, H - B, 11)
  const word = "fill-muted-foreground"
  return (
    <div className="flex flex-col gap-3">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Points scored and allowed per ${PER} trips. ${rows.map((r) => `${say(r)}: scored ${one(r.off)}, allowed ${one(r.def)}`).join("; ")}.`}>
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke="var(--border)" />
        <line x1={x(league)} x2={x(league)} y1={T} y2={H - B} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
        <line x1={L} x2={W - R} y1={y(league)} y2={y(league)} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
        <text x={W - R - 5} y={T + 13} fontSize={11} textAnchor="end" className={word}>Good both ways</text>
        <text x={L + 5} y={H - B - 6} fontSize={11} className={word}>Struggles both ways</text>
        <text x={(L + W - R) / 2} y={H - 4} fontSize={11} textAnchor="middle" className={word}>Points scored</text>
        <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11} textAnchor="middle" className={word}>Points allowed</text>
        {[-2, 0, 2].filter((d) => Math.abs(d) <= reach).map((d) => (
          <g key={d} fontSize={10} className={word}>
            <text x={x(league + d)} y={H - B + 13} textAnchor="middle">{one(league + d)}</text>
            <text x={L - 4} y={y(league + d)} dy="0.35em" textAnchor="end">{one(league + d)}</text>
          </g>
        ))}
        {[...order].reverse().map((r) => {
          const c = r.net >= 0 ? "var(--pos)" : "var(--neg)"
          return (
            <g key={id(r)} className="cursor-pointer" onClick={() => setKey(id(r))}>
              {r === pick && <circle cx={x(r.off)} cy={y(r.def)} r={10} fill="none" stroke="var(--foreground)" strokeWidth={2} />}
              <circle cx={x(r.off)} cy={y(r.def)} r={6} fill={thin(r) ? "var(--card)" : c} stroke={c} strokeWidth={2} />
            </g>
          )
        })}
        {named.map((r, i) => <text key={id(r)} x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={11} fontWeight={600} className="pointer-events-none fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{say(r)}</text>)}
      </svg>
      <p>
        {pick.ids.map((p, i) => <span key={p}>{i > 0 && ", "}<button type="button" className={cn("font-semibold hover:underline", p === pid && "underline")} onClick={() => onOpenPlayer?.(p)}>{name(p)}</button></span>)}
        : scored {one(pick.off)} and allowed {one(pick.def)} per {PER} trips, {pick.wins}-{pick.games - pick.wins} together over {pick.trips} trips.
      </p>
      <ul className="flex flex-col divide-y">
        {rows.map((r) => (
          <li key={id(r)}>
            <button type="button" aria-pressed={r === pick} onClick={() => setKey(id(r))} className={cn("flex min-h-11 w-full items-center gap-2 px-1 text-left", thin(r) && "italic", r === pick && "bg-muted/60 font-semibold")}>
              <span className="flex-1">{say(r)}</span>
              <span className={cn("font-semibold tabular-nums", r.net >= 0 ? "text-pos" : "text-neg")}>{signed(r.net)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
