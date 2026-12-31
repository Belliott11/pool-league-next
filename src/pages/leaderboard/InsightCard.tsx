import { Lightbulb } from "lucide-react"
import { useMemo } from "react"
import { ViewTabs } from "@/components/PanelGroup"
import { Section } from "@/components/Section"
import { betterTeam, CLOSE_CALL, FACTORS, FACTOR_HINT, FACTOR_LABEL, marginBreakdown, passBlame, shotsCreated, turnoverCost, type Breakdown } from "@/lib/insight"
import { formatDateDisplay } from "@/lib/format"
import { PER } from "@/lib/per"
import type { PooleanState } from "@/lib/types"
import { DecidedPlayers } from "./PlayerTables"
import { trustOf } from "@/lib/trust"
import { Grid, Hint, TrustChip, Who } from "./parts"

const sign = (v: number, d = 1) => `${v > 0 ? "+" : ""}${v.toFixed(d)}`
const pct = (v: number | null) => (v === null ? "-" : `${Math.round(v * 100)}%`)
const EARLY = 5 // games before a split of the margin is more than a handful of cases

// Each factor's average points toward one side, as bars either side of zero, with how many games it went that way.
export function FactorBars({ b, side }: { b: Breakdown; side: string }) {
  const max = Math.max(...FACTORS.map((f) => Math.abs(b.edge[f])), 0.5)
  return (
    <div className="flex flex-col gap-3">
      {FACTORS.map((f) => (
        <div key={f} className="flex flex-col gap-1" title={FACTOR_HINT[f]}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="font-medium">{FACTOR_LABEL[f]}</span>
            <span className="tabular-nums">
              <span className="font-semibold">{sign(b.edge[f])} pts</span>
              <span className="text-xs text-muted-foreground"> a game, went {side} way in {b.favored[f]} of {b.games}</span>
            </span>
          </div>
          <div className="relative h-2 rounded-full bg-muted" role="img" aria-label={`${FACTOR_LABEL[f]} ${sign(b.edge[f])} points a game`}>
            <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
            <span
              className={b.edge[f] >= 0 ? "absolute inset-y-0 rounded-full bg-primary" : "absolute inset-y-0 rounded-full bg-muted-foreground/60"}
              style={{ width: `${(Math.abs(b.edge[f]) / max) * 50}%`, [b.edge[f] >= 0 ? "left" : "right"]: "50%" }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

function Decided({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const b = useMemo(() => marginBreakdown(state), [state])
  if (b.games === 0) return <p className="text-sm text-muted-foreground">Shows up once finished games are logged shot by shot.</p>
  return (
    <div className="flex flex-col gap-3">
      <Hint>Every finished game from the winner's side: the margin split into the parts that made it. The parts always add back to the margin. Games won by {b.margin.toFixed(1)} points on average, over {b.games} games.</Hint>
      <FactorBars b={b} side="the winner's" />
      {b.games < EARLY && <Hint>Only {b.games} games so far, so one game can swing any of these.</Hint>}
      <details className="group/more">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-2">Player by player, and did the better team win?</summary>
        <div className="flex flex-col gap-3 pt-2">
          <DecidedPlayers state={state} onOpenPlayer={onOpenPlayer} />
          <BetterTeam state={state} onOpenPlayer={onOpenPlayer} />
        </div>
      </details>
    </div>
  )
}

// Did the better team win? (insight.ts betterTeam): each game's expected margin without shot making, the games shooting flipped, and each
// player's record against the record the expected margins give.
function BetterTeam({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const b = useMemo(() => betterTeam(state), [state])
  if (b.games.length === 0) return null
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? id
  const team = (ids: string[]) => ids.map(name).join(", ")
  const flips = b.games.filter((g) => g.flipped)
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold">Did the better team win?</h4>
      <Hint>
        Each game's margin without the shot-making part: what the shots, turnovers and rebounds would have given at average shooting. When
        that and the real score point to different winners, shooting decided it. The better team on that count won {b.games.length - b.flipped} of{" "}
        {b.games.length} games. Expected wins count a game within {CLOSE_CALL} of even as half a win.
      </Hint>
      {flips.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {flips.map((g) => {
            const [w, l] = g.margin > 0 ? [g.teamA, g.teamB] : [g.teamB, g.teamA]
            return (
              <li key={g.id}>
                <span className="text-muted-foreground">{formatDateDisplay(g.date)}:</span> {team(w)} won by {Math.abs(g.margin)}, but the shots and possessions had{" "}
                {team(l)} ahead by {Math.abs(g.expected).toFixed(1)}.
              </li>
            )
          })}
        </ul>
      )}
      <Grid
        head={["Player", "Record", "Expected", "Won on shooting", "Lost on shooting", "Sample"]}
        rows={b.rows.map((r) => ({
          key: r.id,
          cells: [<Who key="w" state={state} id={r.id} onOpenPlayer={onOpenPlayer} />, `${r.wins}-${r.games - r.wins}`, `${r.xWins}-${r.games - r.xWins}`, String(r.luckyWins), String(r.unluckyLosses), <TrustChip key="t" t={trustOf(r.games, "games")} />],
        }))}
      />
    </section>
  )
}

function PassBlameGrid({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const rows = useMemo(() => passBlame(state), [state])
  if (rows.length === 0) return <Hint>Tag contested shots off a pass as catch and shoot or held it, and this shows whose fault the contest was.</Hint>
  const of = (n: number, d: number) => (d === 0 ? "-" : `${n} of ${d} (${Math.round((n / d) * 100)}%)`)
  return (
    <>
      <Hint>Whose fault a medium or heavy contest off a pass was. On their pass: of the contested shots they set up, how many were shot right on the catch, so the pass led into coverage. On them shooting: of their own contested shots off a pass, how many they held first and let the defense recover.</Hint>
      <Grid
        head={["Player", "On their pass", "On them shooting"]}
        rows={rows.map((r) => ({ key: r.id, cells: [<Who key={r.id} state={state} id={r.id} onOpenPlayer={onOpenPlayer} />, of(r.onPass, r.setUps), of(r.held, r.shots)] }))}
      />
    </>
  )
}

function Created({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const c = useMemo(() => shotsCreated(state), [state])
  const rows = c.rows.filter((r) => r.created >= 5)
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Shows up once passes are tagged on shots.</p>
  return (
    <div className="flex flex-col gap-3">
      <Hint>
        Every shot a player passed to a teammate, made or missed, so a passer is not judged only on the makes. Per {PER} points, with players who set up 5 or more shots.
        {c.league.passedFg !== null && c.league.otherFg !== null && ` Shots off a pass went in ${pct(c.league.passedFg)} of the time, against ${pct(c.league.otherFg)} for the rest.`}
      </Hint>
      <Grid
        head={["Player", "Set up/G", "Went in", "AST/G", "Real AST/G", "Shot quality", "Sample"]}
        rows={rows.map((r) => ({ key: r.id, cells: [<Who key={r.id} state={state} id={r.id} onOpenPlayer={onOpenPlayer} />, r.created25.toFixed(1), pct(r.made / r.created), r.assists25.toFixed(1), r.realAssists25.toFixed(1), `${r.expected.toFixed(2)} pts`, <TrustChip key="t" t={trustOf(r.created, "shots")} />] }))}
      />
      <Hint>Shot quality is the league's average points on that kind of shot from that spot (close, mid, line or deep, plus shot type and how closely it was guarded), so it says how good the looks were, not whether they went in. A contested shot the shooter held first is left out of the passer's shot quality, since the contest was on the shooter. Real AST leaves out those makes too: the shooter made them.</Hint>
      <PassBlameGrid state={state} onOpenPlayer={onOpenPlayer} />
    </div>
  )
}

function Cost({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const t = useMemo(() => turnoverCost(state), [state])
  const rows = t.rows.filter((r) => r.games >= 2)
  if (t.turnovers === 0) return <p className="text-sm text-muted-foreground">Shows up once turnovers are tagged.</p>
  return (
    <div className="flex flex-col gap-3">
      <Hint>
        A possession is worth {t.perPossession.toFixed(2)} points in this league.
        {t.perTurnover !== null && ` The other team's next shot after a turnover scored ${t.perTurnover.toFixed(2)} points on average (${t.followed} cases), so ${t.perTurnover > t.perPossession ? "a giveaway costs a little more than a typical possession" : "a giveaway costs about a typical possession"}.`}
      </Hint>
      <Grid
        head={["Player", "Gave", "Forced", "Net pts/G", "Sample"]}
        rows={rows.map((r) => ({ key: r.id, cells: [<Who key={r.id} state={state} id={r.id} onOpenPlayer={onOpenPlayer} />, String(r.giveaways), String(r.forced), sign(r.net25, 2), <TrustChip key="t" t={trustOf(r.games, "games")} />] }))}
      />
      <Hint>Live-ball turnovers only: a stolen or blocked shot is already counted as a shot. Net is turnovers forced minus turnovers given away, at the league's points per possession.</Hint>
    </div>
  )
}

// The Stats page splits these by topic (asked 2026-11-29: panels grouped by what they answer): shots set up and turnover cost under
// Passing & turnovers, what decided games under Winning.
export function PassingInsightCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  return (
    <Section id="lb-passing-insight" title="Shots set up and turnover cost" icon={Lightbulb} teaser="Who sets up shots, whose fault a contest was, and what a giveaway costs.">
      <ViewTabs
        tabs={[
          { value: "created", label: "Shots set up", node: <Created state={state} onOpenPlayer={onOpenPlayer} /> },
          { value: "cost", label: "Turnover cost", node: <Cost state={state} onOpenPlayer={onOpenPlayer} /> },
        ]}
      />
    </Section>
  )
}

export function DecidedCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  return (
    <Section open id="lb-insight" title="What decided games" icon={Lightbulb} teaser="Every game's margin split into shot quality, shot making, turnovers, rebounds and the rest.">
      <Decided state={state} onOpenPlayer={onOpenPlayer} />
    </Section>
  )
}
