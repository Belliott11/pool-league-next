import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { COIN } from "@/lib/oddsScore"
import { leagueSimModel, READY, RUNS, simCheck } from "@/lib/playerSim"
import { playerName } from "@/lib/playerName"
import type { PooleanState } from "@/lib/types"

const n2 = (x: number) => x.toFixed(2)
const sig = (z: number) => 1 / (1 + Math.exp(-z))
const logit = (p: number) => Math.log(p / (1 - p))
const pc = (x: number) => `${Math.round(x * 100)}%`
const MIN_SHOTS = 15 // players listed in the ratings table

// Models tab: the player sim (playerSim.ts), a challenger to the pre-game read. Its score so far, and the ratings it plays with.
export function PlayerSimCard({ state }: { state: PooleanState }) {
  const name = (id: string) => playerName(state, id)
  const check = useMemo(() => simCheck(state), [state])
  const m = useMemo(() => leagueSimModel(state), [state])
  const L = m.league
  const farRate = (L.make.far * L.mix.far + L.make.three * L.mix.three) / Math.max(0.001, L.mix.far + L.mix.three)
  const rows = [...m.ratings.values()].filter((r) => r.shots >= MIN_SHOTS).sort((a, b) => b.shots - a.shots)
  const verdict = !check.games
    ? "No games to judge yet: it needs a filmed night before the game it calls."
    : check.ready
      ? "It has called more games better than the read, so the dream matchup now takes its chance from the sim."
      : check.games < READY
        ? `Too early to tell: ${check.games} of the ${READY} games needed. Until then the dream matchup keeps the read and shows the sim's number beside it.`
        : "The read still calls games better, so the dream matchup keeps it."
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Player sim against the read</CardTitle>
        <Hint className="text-sm" text={<>
          The sim plays {RUNS.toLocaleString()} games trip by trip under our rules: a shooter picked by how often they have the ball, a 2 or a 3
          from their mix, made or missed by their shooting against their defender&apos;s, misses out of bounds or rebounded at the league&apos;s
          rates and each team&apos;s boards. Ratings come from even-team games unless the Filters menu includes uneven ones. Every filmed game is
          called from the games before it only, then scored by log loss (lower is
          better, a coin flip {n2(COIN)}).
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {check.games > 0 && (
          <p>
            Over {check.games} filmed games: sim <span className="font-semibold tabular-nums">{n2(check.simLoss)}</span> ({check.simRight} winners
            called), read <span className="font-semibold tabular-nums">{n2(check.readLoss)}</span> ({check.readRight}).
          </p>
        )}
        <p>{verdict}</p>
        {rows.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 z-10 bg-card">Player</TableHead>
                <TableHead className="text-right">Close 2s</TableHead>
                <TableHead className="text-right">Far 2s and 3s</TableHead>
                <TableHead className="text-right">Allowed far</TableHead>
                <TableHead className="text-right">Allowed close</TableHead>
                <TableHead className="text-right">Turnovers a touch</TableHead>
                <TableHead className="text-right">Boards a miss</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow className="text-muted-foreground">
                <TableCell className="sticky left-0 z-10 bg-card">League</TableCell>
                <TableCell className="text-right tabular-nums">{pc(L.make.close)}</TableCell>
                <TableCell className="text-right tabular-nums">{pc(farRate)}</TableCell>
                <TableCell className="text-right tabular-nums">{pc(farRate)}</TableCell>
                <TableCell className="text-right tabular-nums">{pc(L.make.close)}</TableCell>
                <TableCell className="text-right tabular-nums">{pc(L.handle)}</TableCell>
                <TableCell className="text-right tabular-nums">{pc(L.boards)}</TableCell>
              </TableRow>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="sticky left-0 z-10 bg-card">{name(r.id)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pc(sig(logit(L.make.close) + r.inside))}</TableCell>
                  <TableCell className="text-right tabular-nums">{pc(sig(logit(farRate) + r.shooting))}</TableCell>
                  <TableCell className="text-right tabular-nums">{pc(sig(logit(farRate) + r.perimeter))}</TableCell>
                  <TableCell className="text-right tabular-nums">{pc(sig(logit(L.make.close) + r.rim))}</TableCell>
                  <TableCell className="text-right tabular-nums">{pc(r.handle)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pc(r.boards)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <p className="text-xs text-muted-foreground">
          Each number leans toward the league until a player has enough shots, touches or misses behind it. Nothing measures height, so offensive
          rebounds stand in for size.
        </p>
      </CardContent>
    </Card>
  )
}
