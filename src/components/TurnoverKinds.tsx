import { useMemo } from "react"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { playerName } from "@/lib/players"
import { kindLabel, MIN_TOV, turnoverKinds, type KindKey, type KindLine } from "@/lib/turnoverKinds"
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
  const hint = `Every turnover where the other team got the ball live, by the kind tagged in stat entry (a miss that goes out of bounds is a miss, not a turnover). Stolen is how often it was a steal; points off is what the other team scored before the ball changed hands again, from the games with video times. ${pid ? `The league's shares are beside ${name}'s.` : `A player's usual kind shows from ${MIN_TOV} turnovers; italics mean fewer.`}`
  return (
    <Card>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Player</TableHead>
                <TableHead className="text-right">A game</TableHead>
                <TableHead>Usually</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...k.rows].sort((a, b) => b.perGame - a.perGame).map((r) => (
                <TableRow key={r.id}>
                  <TableCell className={cn(r.n < MIN_TOV && "italic")}>
                    <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpenPlayer?.(r.id)}>{playerName(state, r.id)}</button>
                    <span className="block text-xs text-muted-foreground">{r.n} in {r.games} {r.games === 1 ? "game" : "games"}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.perGame.toFixed(1)}</TableCell>
                  <TableCell className="whitespace-normal">{r.usual.length ? usualText(r.usual) : <span className="text-muted-foreground">too few</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
