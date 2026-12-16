import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateDisplay } from "@/lib/format"
import { COIN, preGameCalls, priorGamesCheck, scorecard, temperatureCheck } from "@/lib/oddsScore"
import { PRIOR_GAMES } from "@/lib/matchup"
import type { PooleanState } from "@/lib/types"

const n2 = (x: number) => x.toFixed(2)

// Models tab: how good the odds were, night by night (scorecard.ts). Lower is better; a coin flip scores 0.69.
export function OddsScoreCard({ state }: { state: PooleanState }) {
  const s = useMemo(() => scorecard(state), [state])
  const temp = useMemo(() => temperatureCheck(preGameCalls(state)), [state])
  const prior = useMemo(() => priorGamesCheck(), [state]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!s.total.games) return null
  const t = s.total
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">How good were the odds?</CardTitle>
        <Hint className="text-sm" text={<>
          Every game called from the nights before it only. The score is log loss: lower is better, and a coin flip scores {n2(COIN)}. Live
          is the game&apos;s own odds at the tip and after every basket, averaged over the game.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p>
          The favourite won <span className="font-semibold tabular-nums">{t.right}</span> of {t.games}. Pre-game read{" "}
          <span className="font-semibold tabular-nums">{n2(t.loss)}</span>
          {t.live && <>, live odds <span className="font-semibold tabular-nums">{n2(t.live.loss)}</span> over {t.live.games} filmed games</>}.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Night</TableHead>
              <TableHead className="text-right">Favourite won</TableHead>
              <TableHead className="text-right">Read</TableHead>
              <TableHead className="text-right">Live</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...s.nights].reverse().map((n) => (
              <TableRow key={n.date}>
                <TableCell>{formatDateDisplay(n.date)}</TableCell>
                <TableCell className="text-right tabular-nums">{n.right} of {n.games}</TableCell>
                <TableCell className="text-right tabular-nums">{n2(n.loss)}</TableCell>
                <TableCell className="text-right tabular-nums">{n.live ? n2(n.live.loss) : "no film"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-muted-foreground">
          Too sure or too cautious? Pulling each night&apos;s calls by what the earlier nights suggest scores {n2(temp.corrected)} against{" "}
          {n2(temp.plain)} as it is, so the read {temp.corrected < temp.plain ? "would do better corrected: time to look at changing it." : "stays as it is."}
        </p>
        {prior && (
          <p className="text-muted-foreground">
            This season&apos;s ratings lean on last year&apos;s by {PRIOR_GAMES} games. Over this season&apos;s {prior.games} called games{" "}
            {prior.rows.map((r) => `${r.n} games scores ${n2(r.loss)}`).join(", ")}
            {prior.best === PRIOR_GAMES ? ", so it stays." : `, so ${prior.best} would do better.`}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
