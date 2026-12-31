import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Hint } from "@/components/Hint"
import { Button } from "@/components/ui/button"
import { joinNames } from "@/lib/format"
import { nightLineWords, nightTeams, type NightLine } from "@/lib/nightTeams"
import { poolNameOf } from "@/lib/real"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// How the teams moved through a night (src/lib/nightTeams.ts) on the night recap: a column a game with its two teams stacked, the winners
// shaded, and a line a player from game to game. One player's line is picked out, and one game is spelled out underneath.

const W = 380, L = 52, R = 52, T = 10, ROW = 24, GAP = 16, B = 22

export function NightTeamsChart({ state, date, onOpenGame }: { state: PooleanState; date: string; onOpenGame: (id: string) => void }) {
  const t = useMemo(() => nightTeams(state, date), [state, date])
  const [picked, setPicked] = useState<string | null>(null)
  const [at, setAt] = useState(0)
  if (!t) return null
  const n = t.games.length
  const game = t.games[Math.min(at, n - 1)]
  const i0 = Math.min(at, n - 1)
  const line = t.lines.find((l) => l.id === picked) ?? t.lines[0]
  const name = (id: string) => poolNameOf(state, id)
  const first = (id: string) => name(id).split(" ")[0]
  const names = (ids: string[]) => joinNames([...ids].sort((p, q) => first(p).localeCompare(first(q))).map(first))
  const H = T + t.rows * ROW + GAP + B
  const step = (W - L - R) / (n - 1)
  const x = (i: number) => L + i * step
  const y = (r: number) => T + (r + 0.5) * ROW + (r >= t.split ? GAP : 0)
  const half = Math.min(11, step / 2 - 1.5)
  const draw = (l: NightLine, mine: boolean) => {
    const on = l.at.flatMap((r, i) => (r === null ? [] : [[i, r] as const]))
    const c = mine ? "var(--primary)" : "var(--muted-foreground)"
    return (
      <g key={l.id}>
        {on.slice(1).map(([i, r], k) => {
          const [j, q] = on[k]
          const [x1, y1, x2, y2] = [x(j), y(q), x(i), y(r)]
          return <path key={i} d={`M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`} fill="none" stroke={c} strokeOpacity={mine ? 1 : i - j > 1 ? 0.28 : 0.5} strokeWidth={mine ? 3.5 : 1.5} strokeDasharray={i - j > 1 ? "2 5" : undefined} strokeLinecap="round" />
        })}
        {on.map(([i, r]) => <circle key={i} cx={x(i)} cy={y(r)} r={mine ? 5 : 3} fill={c} />)}
      </g>
    )
  }
  // Names at both ends; whoever is in neither the first game nor the last gets theirs by their first dot.
  const label = (id: string, px: number, r: number, anchor: "start" | "end" | "middle", dy = "0.35em") => (
    <text key={`${id}${px}`} x={px} y={y(r)} dy={dy} fontSize={11} textAnchor={anchor} fontWeight={id === line.id ? 700 : 500} stroke="var(--card)" strokeWidth={3} paintOrder="stroke" className="fill-foreground">{first(id)}</text>
  )
  const won = game.won === "top" ? game.top : game.bottom
  const lost = game.won === "top" ? game.bottom : game.top
  const score = game.score && `${Math.max(...game.score)}-${Math.min(...game.score)}`
  return (
    <section className="flex flex-col gap-2" aria-label="How the teams moved" data-panel="How the teams moved">
      <h3 className="font-display text-lg font-bold">How the teams moved</h3>
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 text-sm">
        <p>{n} games, {t.lineups === n ? "never the same teams twice" : t.lineups === 1 ? "the same teams every time" : `${t.lineups} different matchups`}.</p>
        <Hint className="text-xs" text="A column a game, first to last, with one team stacked above the other and the winners shaded. Follow a line to see who a player was with each time. A dashed line is games sat out. Which team is on top means nothing. Every result of the night, filmed or not." />
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-xl" aria-label={`The teams in each of ${n} games: ${t.games.map((g, i) => `game ${i + 1}, ${names(g.won === "top" ? g.top : g.bottom)} beat ${names(g.won === "top" ? g.bottom : g.top)}`).join("; ")}`}
          onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((((e.clientX - b.left) / b.width) * W - L) / step)))) }}>
          {t.games.map((g, i) => {
            const box = (ids: string[], top: boolean) => {
              const y0 = top ? y(t.split - ids.length) : y(t.split)
              const win = (g.won === "top") === top
              return <rect key={String(top)} x={x(i) - half} y={y0 - ROW / 2 + 1} width={half * 2} height={ids.length * ROW - 2} rx={6} fill={win ? "var(--pos)" : "none"} fillOpacity={0.28} stroke={i === i0 ? "var(--foreground)" : win ? "none" : "var(--border)"} strokeWidth={i === i0 ? 1.6 : 1} />
            }
            return <g key={i}>{box(g.top, true)}{box(g.bottom, false)}<text x={x(i)} y={H - 6} fontSize={11} textAnchor="middle" fontWeight={i === i0 ? 700 : 400} className={i === i0 ? "fill-foreground" : "fill-muted-foreground"}>{i + 1}</text></g>
          })}
          {t.lines.filter((l) => l !== line).map((l) => draw(l, false))}
          {draw(line, true)}
          {t.lines.map((l) => {
            const a = l.at[0], z = l.at[n - 1]
            const k = l.at.findIndex((r) => r !== null)
            return <g key={l.id}>{a !== null && label(l.id, L - half - 5, a, "end")}{z !== null && label(l.id, W - R + half + 5, z, "start")}{a === null && z === null && label(l.id, x(k), l.at[k]!, "middle", "-0.6em")}</g>
          })}
        </svg>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="size-11 shrink-0" aria-label="Game before" disabled={i0 === 0} onClick={() => setAt(i0 - 1)}><ChevronLeft aria-hidden /></Button>
          <p aria-live="polite" className="min-w-0 flex-1 text-center">
            <b>Game {i0 + 1}</b>: {names(won)} beat {names(lost)}{score ? ` ${score}` : ""}.
            {game.gameId && <> <button type="button" className="font-medium text-primary hover:underline" onClick={() => onOpenGame(game.gameId!)}>Open the game</button></>}
          </p>
          <Button variant="outline" size="icon" className="size-11 shrink-0" aria-label="Game after" disabled={i0 === n - 1} onClick={() => setAt(i0 + 1)}><ChevronRight aria-hidden /></Button>
        </div>
        <p aria-live="polite"><b>{name(line.id)}</b>: {nightLineWords(line, n)}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Whose line">
          {t.lines.map((l) => <button key={l.id} type="button" aria-pressed={l === line} onClick={() => setPicked(l.id)} className={cn("min-h-11 rounded-md border px-3 text-xs", l === line ? "border-foreground font-semibold" : "border-border text-muted-foreground")}>{name(l.id)}</button>)}
        </div>
      </div>
    </section>
  )
}
