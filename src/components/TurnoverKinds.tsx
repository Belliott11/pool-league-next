import { useMemo, useState } from "react"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { playerName } from "@/lib/players"
import { kindLabel, MIN_TOV, turnoverKinds, type KindKey, type KindLine, type TovRow } from "@/lib/turnoverKinds"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// How the ball gets lost (src/lib/turnoverKinds.ts), on the Stats page's and the Player page's Passing tabs after the classic panels: each
// kind of live-ball turnover with how often it was a steal and what the other team scored off it, then who loses it and how. On a player's
// page, their own kinds against the league's, with the plays of each kind to watch.

const pct = (n: number) => `${Math.round(n * 100)}%`
const off = (l: KindLine | undefined) => (l && l.pointsOff !== null ? l.pointsOff.toFixed(1) : "-")
// How each kind reads in a sentence ("mostly on ...") and on its watch button ("Watch the ...").
const SAY: Record<KindKey, [string, string]> = {
  badPass: ["bad passes", "bad passes"], lostHandle: ["lost handles", "lost handles"], stripped: ["getting stripped", "strips"],
  driveError: ["losing it on drives", "drives lost"], decisionError: ["bad decisions", "bad decisions"], other: ["other turnovers", "others"],
  untagged: ["untagged turnovers", "untagged ones"],
}
const FILL: Record<KindKey, string> = {
  badPass: "var(--team-a)", lostHandle: "var(--team-b)", stripped: "color-mix(in oklab, var(--team-a) 45%, var(--card))", driveError: "var(--chart-2)", decisionError: "var(--muted-foreground)",
  other: "var(--border)", untagged: "var(--border)",
}
const plural = (k: KindKey) => SAY[k][0]
const usualText = (ks: KindKey[]) => ks.map(plural).join(" and ")

export function TurnoverKindsCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const k = useMemo(() => turnoverKinds(state), [state])
  const lines = k.league.filter((l) => l.kind !== "untagged")
  if (k.total < 10 || lines.length < 2) return null
  const known = lines.filter((l) => l.known >= 3 && l.pointsOff !== null).sort((a, b) => b.pointsOff! - a.pointsOff!)
  const costly = known[0]
  const cheap = known.at(-1)
  const row = pid ? k.rows.find((r) => r.id === pid) : undefined
  if (pid && (!row || row.n === 0)) return null
  const name = pid ? playerName(state, pid) : ""
  const rates = k.rows.map((r) => r.perGame).sort((a, b) => a - b)
  const middle = rates.length ? (rates[(rates.length - 1) >> 1] + rates[rates.length >> 1]) / 2 : null
  const hint = `Every turnover where the other team got the ball live, by the kind tagged in stat entry (a miss that goes out of bounds is a miss, not a turnover). Stolen is how often it was a steal; points off is what the other team scored before the ball changed hands again, from the games with video times. ${pid ? `The league's shares are beside ${name}'s.` : `Each bar is a player's turnovers a normal-length game, split by kind; tap one for the plays. Italics mean under ${MIN_TOV} turnovers.`}`
  return (
    <Card data-panel={pid ? undefined : "How the ball gets lost"}>
      <CardHeader>
        <CardTitle className="font-display">{pid ? `How ${name} loses the ball` : "How the ball gets lost"}</CardTitle>
        <Hint className="text-sm" text={hint} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {row ? (
          <p>
            {name} loses it {row.perGame.toFixed(1)} times a game over {row.games} {row.games === 1 ? "game" : "games"}
            {middle !== null && ` (league middle ${middle.toFixed(1)})`}
            {row.usual.length ? <>, mostly on <span className="font-semibold">{usualText(row.usual)}</span> ({row.kinds[row.usual[0]]} of {row.n}{row.usual.length > 1 ? " each" : ""}).</> : "."}
          </p>
        ) : (
          costly && cheap && costly !== cheap && (
            <p>
              <span className="font-semibold">{kindLabel(costly.kind)}</span> costs the most: the other team scored {off(costly)} points off each, against{" "}
              {off(cheap)} off a {kindLabel(cheap.kind).toLowerCase()}.
            </p>
          )
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kind</TableHead>
              {row && <TableHead className="text-right">{name}</TableHead>}
              <TableHead className="text-right">{row ? "League" : "Share"}</TableHead>
              <TableHead className={cn("text-right", row && "hidden sm:table-cell")}>Stolen</TableHead>
              <TableHead className="text-right">{row ? "Pts off" : "Points off"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => {
              const n = row?.kinds[l.kind] ?? 0
              return (
                <TableRow key={l.kind} className={cn(row?.usual.includes(l.kind) && "bg-muted/60")}>
                  <TableCell className="font-medium">{kindLabel(l.kind)}</TableCell>
                  {row && (
                    <TableCell className="text-right tabular-nums">
                      {n ? pct(n / row.n) : "-"}
                      <span className="block text-xs text-muted-foreground">{n} of {row.n}</span>
                    </TableCell>
                  )}
                  <TableCell className="text-right tabular-nums">{pct(l.share)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", row && "hidden sm:table-cell")}>{pct(l.stolen)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", l === costly && "font-semibold text-neg")}>{off(l)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {row ? (
          <div className="flex flex-col gap-2">
            {lines.map((l) => {
              const plays = row.plays.filter((p) => p.t !== null && (state.games.find((g) => g.id === p.gameId)?.turnoverEvents.find((t) => t.id === p.id)?.turnoverType ?? "untagged") === l.kind)
              return plays.length ? <PlaysToWatch key={l.kind} state={state} plays={plays} label={`Watch the ${SAY[l.kind][1]} (${plays.length})`} /> : null
            })}
          </div>
        ) : (
          <Bars state={state} rows={k.rows} kinds={k.league.map((l) => l.kind)} onOpenPlayer={onOpenPlayer} />
        )}
      </CardContent>
    </Card>
  )
}

// Who loses it and how, in place of the two classic tables: a bar a player, turnovers a game, split by kind. The one picked says its numbers
// and offers its plays, a button a kind.
function Bars({ state, rows, kinds, onOpenPlayer }: { state: PooleanState; rows: TovRow[]; kinds: KindKey[]; onOpenPlayer?: (id: string) => void }) {
  const list = useMemo(() => [...rows].filter((r) => r.n > 0).sort((a, b) => b.perGame - a.perGame), [rows])
  const [who, setWho] = useState<string | null>(null)
  if (!list.length) return null
  const max = Math.max(...list.map((r) => r.perGame))
  const me = list.find((r) => r.id === who)
  const kindOf = (gameId: string, id: string) => state.games.find((g) => g.id === gameId)?.turnoverEvents.find((t) => t.id === id)?.turnoverType ?? "untagged"
  const spoken = (r: TovRow) => kinds.filter((x) => r.kinds[x]).map((x) => `${r.kinds[x]} ${kindLabel(x).toLowerCase()}`).join(", ")
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {kinds.map((x) => <span key={x} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-sm" style={{ background: FILL[x] }} />{kindLabel(x)}</span>)}
      </div>
      <ul className="flex flex-col">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" aria-expanded={who === r.id} onClick={() => setWho(who === r.id ? null : r.id)} aria-label={`${playerName(state, r.id)}: ${r.perGame.toFixed(1)} turnovers a game. ${spoken(r)}`}
              className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left", r.n < MIN_TOV && "italic", who === r.id && "bg-muted/60")}>
              <span className="w-16 shrink-0 truncate font-medium sm:w-24">{playerName(state, r.id)}</span>
              <span className="h-4 flex-1" aria-hidden>
                <span className="flex h-full gap-px overflow-hidden rounded-sm" style={{ width: `${(r.perGame / max) * 100}%` }}>
                  {kinds.filter((x) => r.kinds[x]).map((x) => <span key={x} className="h-full" style={{ width: `${(r.kinds[x]! / r.n) * 100}%`, background: FILL[x] }} />)}
                </span>
              </span>
              <span className="w-9 shrink-0 text-right font-semibold tabular-nums">{r.perGame.toFixed(1)}</span>
            </button>
            {me && who === r.id && (
              <div className="flex flex-col gap-2 border-l-2 border-primary py-1 pl-3">
                <p>{r.n} in {r.games} {r.games === 1 ? "game" : "games"}: {spoken(r)}. That is {pct(r.rate)} of what {playerName(state, r.id)} finishes, shots and turnovers together. {onOpenPlayer && <button type="button" className="font-medium text-primary hover:underline" onClick={() => onOpenPlayer(r.id)}>Open {playerName(state, r.id)}</button>}</p>
                {kinds.map((x) => {
                  const plays = r.plays.filter((p) => p.t !== null && kindOf(p.gameId, p.id) === x)
                  return plays.length ? <PlaysToWatch key={x} state={state} plays={plays} label={`Watch the ${SAY[x][1]} (${plays.length})`} /> : null
                })}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
