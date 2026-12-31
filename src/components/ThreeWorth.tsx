import { useMemo, useState } from "react"
import { Dumbbell } from "@/components/Dumbbell"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { breakEvenThree, leagueShooter, playerShooter, possessionOdds, PRIOR_SHOTS, shotKinds, situations, tripRates, type Shooter } from "@/lib/shotChoice"
import { liveTargetOf } from "@/lib/live"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

// "Is a 3 worth it?": how often a 3 has to go in to beat a 2, at the scores that come up, for the league and for each player. Counts
// where misses end up (out of bounds is the other team's ball). The math is in src/lib/shotChoice.ts.

const pct = (p: number) => `${Math.round(p * 100)}%`

function verdict(p3: number, need: number | null): { text: string; tone: "three" | "two" | "even" } {
  if (need === null) return { text: "Take the 2", tone: "two" }
  if (Math.abs(p3 - need) < 0.02) return { text: "About even", tone: "even" }
  return p3 > need ? { text: "The 3", tone: "three" } : { text: "The 2", tone: "two" }
}

// The target most of the filmed games were played to, for the default.
function usualTarget(state: PooleanState): number {
  const counts = new Map<number, number>()
  for (const g of state.games) if (g.scoringEvents.length && !g.liveInProgress) counts.set(liveTargetOf(g), (counts.get(liveTargetOf(g)) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 21
}

export function ThreeWorth({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const [target, setTarget] = useState(() => usualTarget(state))
  const [spot, setSpot] = useState(1)
  const data = useMemo(() => {
    const league = leagueShooter(state)
    const kinds = shotKinds(state)
    const rates = tripRates(state)
    const W = possessionOdds(target, rates.t2, rates.t3)
    const spots = situations(target)
    const heaves = state.games.flatMap((g) => g.scoringEvents.filter((e) => e.points === 3 && e.shotType === "deepHeave"))
    const players = state.players
      .map((p) => ({ id: p.id, s: playerShooter(state, p.id, league) }))
      .filter((r) => r.s.three.att >= 5)
      .sort((a, b) => b.s.three.att - a.s.three.att)
    return { league, kinds, W, spots, heaves, players }
  }, [state, target])
  const { league, kinds, W, spots } = data
  if (kinds.three.att < 10 || kinds.two.att < 10) return null
  const mid = spots[1]
  // How much the out-of-bounds difference moves the bar: the same with a missed 3 coming back as often as a missed 2.
  const flat = breakEvenThree(W, mid.a, mid.b, { ...league, keep3: league.keep2 })
  const real = breakEvenThree(W, mid.a, mid.b, league)
  const name = pid ? playerName(state, pid) : ""
  const mine = pid ? playerShooter(state, pid, league) : null
  const shooter: Shooter = mine ?? league

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Is a 3 worth it?</CardTitle>
        <Hint className="text-sm" text={<>
          How often a 3 has to go in to beat {pid ? `${name}'s` : "a"} 2, counting where the misses go. A missed 3 goes out of bounds {pct(league.oob3)} of the time (a missed 2,{" "}
          {pct(league.oob2)}), and the shooting team gets it back {pct(league.keep3)} of the time (a missed 2, {pct(league.keep2)}).
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Games to</span>
          {[16, 21].map((t) => (
            <Button key={t} size="sm" variant={t === target ? "default" : "outline"} aria-pressed={t === target} onClick={() => setTarget(t)}>
              {t}
            </Button>
          ))}
        </div>
        {mine && (
          <p>
            {name} makes {mine.two.made} of {mine.two.att} twos and {mine.three.made} of {mine.three.att} threes. Leaning on the league's rates until there are more shots, that is{" "}
            <span className="font-semibold">{pct(mine.p2)}</span> on 2s and <span className="font-semibold">{pct(mine.p3)}</span> on 3s
            {mine.three.misses >= 5 ? `, and ${pct(mine.three.oob / mine.three.misses)} of the missed 3s went out of bounds` : ""}.
          </p>
        )}
        <Dumbbell wide from="A 3 has to go in" to={pid ? "Goes in" : "League's 3s go in"} kind="pct" unit="" last="Better" rows={spots.map((x) => {
          const need = breakEvenThree(W, x.a, x.b, shooter)
          return { id: null, name: `${x.label}\n${x.a}-${x.b}`, from: need, to: shooter.p3, right: verdict(shooter.p3, need).text, under: need === null ? "never enough" : `needs ${pct(need)}`, label: `${x.label}, ${x.a} to ${x.b}: a 3 has to go in ${need === null ? "more than it ever could" : pct(need)}, it goes in ${pct(shooter.p3)}. ${verdict(shooter.p3, need).text}.` }
        })} />
        {!pid && data.players.length > 0 && (
          <div>
            <div className="mb-1 font-semibold">Player by player</div>
            <div className="mb-2 flex flex-wrap gap-2">
              {spots.map((x, i) => (
                <Button key={x.label} size="sm" variant={i === spot ? "default" : "outline"} aria-pressed={i === spot} onClick={() => setSpot(i)}>{x.label}</Button>
              ))}
            </div>
            <Dumbbell from="Has to go in" to="Their 3s go in" kind="pct" unit="" last="Better" onOpenPlayer={onOpenPlayer} rows={data.players.map(({ id, s }) => {
              const need = breakEvenThree(W, spots[spot].a, spots[spot].b, s)
              const v = verdict(s.p3, need).text
              return { id, name: playerName(state, id), from: need, to: s.p3, right: v, under: need === null ? "never enough" : `needs ${pct(need)}`, note: `2s ${pct(s.p2)} (${s.two.made} of ${s.two.att}), 3s ${pct(s.p3)} (${s.three.made} of ${s.three.att})`, label: `${playerName(state, id)}: 3s go in ${pct(s.p3)}, ${need === null ? "never enough" : `they need ${pct(need)}`}. ${v}.` }
            })} />
            <Hint className="mt-1 text-xs" text={<>The blue dot past the grey one means take the 3. A better 2 shooter needs a better 3 to make the 3 worth it.</>} />
          </div>
        )}
        <ul className="flex list-disc flex-col gap-1 pl-5 text-xs text-muted-foreground">
          <li>
            Where misses go matters: for the league, if a missed 3 came back as often as a missed 2, the bar {mid.label.toLowerCase()} would be {flat === null ? "lower" : pct(flat)} instead of{" "}
            {real === null ? "out of reach" : pct(real)}. Most missed 2s are lost too, so the gap is smaller than the out-of-bounds numbers suggest.
          </li>
          <li>
            Each player's rates lean on the league's as if they had {PRIOR_SHOTS} more shots at the league's rates, so a hot week on a few threes does not swing it. Teams are taken as
            even, so this is about the shot, not the matchup.
          </li>
          {data.heaves.length > 0 && (
            <li>
              {data.heaves.length} of the {kinds.three.att} threes were deep heaves, and {data.heaves.filter((e) => e.made !== false).length} of those went in.
            </li>
          )}
          <li>Up 2 late, either basket wins it, so the better shot is simply the one more likely to go in.</li>
        </ul>
      </CardContent>
    </Card>
  )
}
