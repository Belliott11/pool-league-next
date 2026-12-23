import { useMemo, useState } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import { biggestMove, KIND_LABEL, KINDS, MIN_SHOTS, MIN_SLICE, mixBoard, share, SPLIT_LABEL, SPLITS, THIN, threeShare, type Kind, type Slice, type Split } from "@/lib/shotMix"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Shot mix by time (src/lib/shotMix.ts): a bar of shot kinds for each stage of the game, time on the ball or night, for the league or one
// player with the league's bar under it, then every player side by side for one of those slices. On the Stats page's Shooting tab, and the
// Player page's starting on that player.

const FILL: Record<Kind, string> = {
  catch: "var(--team-a)", drive: "var(--chart-2)", move: "var(--chart-4)", dunk: "var(--team-b)", heave: "var(--muted-foreground)", other: "var(--border)",
}
const pct = (x: number) => `${Math.round(x * 100)}%`
const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")

function Bar({ s, kinds, slim }: { s: Slice; kinds: Kind[]; slim?: boolean }) {
  return (
    <span className={cn("flex w-full gap-px overflow-hidden rounded-sm", slim ? "h-2" : "h-5")} aria-hidden>
      {kinds.filter((k) => s.kinds[k] > 0).map((k) => <span key={k} className="h-full" style={{ width: `${share(s, k) * 100}%`, background: FILL[k] }} />)}
    </span>
  )
}
const spoken = (s: Slice, kinds: Kind[]) => `${s.shots} shots, ${pct(threeShare(s))} 3s, ${kinds.filter((k) => s.kinds[k] > 0).map((k) => `${KIND_LABEL[k].toLowerCase()} ${pct(share(s, k))}`).join(", ")}`

export function ShotMixCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const board = useMemo(() => mixBoard(state), [state])
  const [split, setSplit] = useState<Split>("stage")
  const [who, setWho] = useState<string | null>(pid ?? null)
  const [at, setAt] = useState(0)
  if (board.league.shots < MIN_SHOTS || (pid && !board.players.some((p) => p.id === pid))) return null
  const me = board.players.find((p) => p.id === who)
  const league = board.league[split]
  const mine = me ? me.mix[split] : league
  const label = (s: Slice) => (split === "night" ? formatDateDisplay(s.key) : s.label)
  const kinds = KINDS.filter((k) => board.league.stage.some((s) => s.kinds[k] > 0))
  const name = me ? playerName(state, me.id) : "The league"
  const move = biggestMove(mine)
  const slot = Math.min(at, league.length - 1)
  const side = board.players.map((p) => ({ id: p.id, s: p.mix[split][slot] })).filter((x) => x.s.shots >= MIN_SLICE).sort((a, b) => threeShare(b.s) - threeShare(a.s) || b.s.shots - a.s.shots)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">Shot mix by time</CardTitle>
        <Hint className="text-sm" text={<>
          Which shots get taken, and how that changes through a game, a possession or the summer. Stage of the game goes by the leading score
          against the target. Time on the ball is the seconds since the team got it, second chances left out. Players need {MIN_SHOTS} shots;
          filmed games under the Filters.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Split shots by">
          {SPLITS.map((k) => <button key={k} type="button" aria-pressed={split === k} onClick={() => { setSplit(k); setAt(0) }} className={chip(split === k)}>{SPLIT_LABEL[k]}</button>)}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Whose shots">
          <button type="button" aria-pressed={!me} onClick={() => setWho(null)} className={chip(!me)}>Everyone</button>
          {board.players.map((p) => <button key={p.id} type="button" aria-pressed={who === p.id} onClick={() => setWho(p.id)} className={chip(who === p.id)}>{playerName(state, p.id)}</button>)}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {kinds.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-3.5 rounded-sm" style={{ background: FILL[k] }} />{KIND_LABEL[k]}</span>)}
        </div>
        <ul className="flex flex-col gap-3">
          {mine.map((s, i) => (
            <li key={s.key} className="flex flex-col gap-1" aria-label={`${label(s)}: ${s.shots >= MIN_SLICE ? spoken(s, kinds) : "too few shots"}`}>
              <span className={cn("flex items-baseline justify-between gap-2", s.shots < THIN && "italic")}>
                <span className="font-medium">{label(s)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {s.shots >= MIN_SLICE ? `${pct(threeShare(s))} 3s, ${s.shots} shots, ${(s.points / s.shots).toFixed(2)} a shot` : `${s.shots === 0 ? "No" : s.shots} ${s.shots === 1 ? "shot" : "shots"}`}
                </span>
              </span>
              {s.shots >= MIN_SLICE && <Bar s={s} kinds={kinds} />}
              {me && s.shots >= MIN_SLICE && league[i].shots >= MIN_SLICE && (
                <span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="shrink-0">League</span><Bar s={league[i]} kinds={kinds} slim /></span>
              )}
            </li>
          ))}
        </ul>
        {move && (
          <p>
            {name}: {KIND_LABEL[move.kind].toLowerCase()} goes from {pct(share(move.from, move.kind))} of shots ({label(move.from).toLowerCase()}) to {pct(share(move.to, move.kind))} ({label(move.to).toLowerCase()}).
          </p>
        )}
        {board.players.length > 1 && (
          <section className="flex flex-col gap-2 border-t pt-3" aria-label="Person to person">
            <h4 className="font-semibold">Person to person</h4>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Compare everyone in">
              {league.map((s, i) => <button key={s.key} type="button" aria-pressed={slot === i} onClick={() => setAt(i)} className={chip(slot === i)}>{label(s)}</button>)}
            </div>
            {side.length === 0 ? <p className="text-muted-foreground">Nobody has {MIN_SLICE} shots here yet.</p> : (
              <ul className="flex flex-col">
                {side.map(({ id, s }) => (
                  <li key={id}>
                    <button type="button" onClick={() => onOpenPlayer?.(id)} aria-label={`${playerName(state, id)}: ${spoken(s, kinds)}`}
                      className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left", id === (who ?? pid) && "bg-muted/60", s.shots < THIN && "italic")}>
                      <span className="w-16 shrink-0 truncate font-medium sm:w-24">{playerName(state, id)}</span>
                      <Bar s={s} kinds={kinds} />
                      <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{pct(threeShare(s))} 3s, {s.shots}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <p className="text-xs text-muted-foreground">Italics: under {THIN} shots.</p>
      </CardContent>
    </Card>
  )
}
