import { useCallback, useEffect, useMemo, useState } from "react"
import { Users } from "lucide-react"
import { Hint } from "@/components/Hint"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getClient } from "@/lib/cloud"
import {
  addDays, CAP, fantasyOpen, isLocked, rosterCost, rosterProblem, ROSTER, salaries, SCORING, standings, today, weekEnd, weekOf, weekScores, type FantasyPick,
} from "@/lib/fantasy"
import { loadFantasy, saveFantasy } from "@/lib/fantasyCloud"
import { pulse } from "@/lib/feel"
import { formatDateDisplay } from "@/lib/format"
import { myPlayerId, useWho } from "@/lib/identity"
import { playerName } from "@/lib/players"
import type { Game, PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PreviewNote } from "@/components/PreviewNote"
import { exampleFantasy, exampleName, isExampleVoter, usePreview } from "@/lib/preview"

// Weekly fantasy (fantasy.ts): pick ROSTER players under the cap each week, scored from every game they play that week. The picker is for
// this week until its first basket, then for next week. Others' rosters stay hidden until a week locks, so nobody copies a roster.

const money = (n: number) => `$${n.toLocaleString("en-US")}`
const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const voterName = (state: PooleanState, v: string) => (isExampleVoter(v) ? exampleName(v) : playerName(state, v))

function useFantasy() {
  const client = getClient()
  const [picks, setPicks] = useState<FantasyPick[]>([])
  const refresh = useCallback(() => {
    if (client) void loadFantasy(client).then(setPicks)
  }, [client])
  useEffect(refresh, [refresh])
  return { client, picks, setPicks, refresh }
}

export function FantasyCard({ state }: { state: PooleanState }) {
  const { client, picks: own, setPicks, refresh } = useFantasy()
  // The editor's preview (preview.ts) adds three example rosters on the latest week with games, so a locked week and the table show.
  const preview = usePreview()
  const example = useMemo(() => (preview ? exampleFantasy(state) : null), [preview, state])
  const picks = useMemo(() => (example ? [...own, ...example.picks] : own), [own, example])
  const who = useWho()
  const me = myPlayerId(who, state.players)
  const current = weekOf(today())
  const locked = isLocked(state, current)
  const week = locked ? addDays(current, 7) : current
  const sal = useMemo(() => salaries(state, week), [state, week])
  const prices = useMemo(() => new Map([...sal].map(([id, v]) => [id, v.salary])), [sal])
  const saved = picks.find((p) => p.week === week && p.voter === me)
  const [draft, setDraft] = useState<string[] | null>(null)
  const roster = draft ?? saved?.players ?? []
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "refused">("idle")
  const [showAll, setShowAll] = useState(false)
  if (!client || (!fantasyOpen(state) && !preview)) return null

  const comingIds = new Set((state.rsvps ?? []).filter((r) => r.date >= week && r.date <= weekEnd(week)).flatMap((r) => r.playerIds))
  const takers = (id: string) => picks.filter((p) => p.week === week && p.players.includes(id)).length
  const cost = rosterCost(roster, prices)
  const left = CAP - cost
  const problem = me ? rosterProblem(me, roster, prices) : null
  const changed = !saved || saved.players.slice().sort().join() !== roster.slice().sort().join()
  const pool = [...sal]
    .filter(([id]) => id !== me)
    .sort((a, b) => Number(comingIds.has(b[0])) - Number(comingIds.has(a[0])) || b[1].salary - a[1].salary || a[0].localeCompare(b[0]))
  const shown = showAll || pool.length <= 10 ? pool : pool.filter(([id], i) => i < 10 || roster.includes(id))

  const toggle = (id: string) => {
    setStatus("idle")
    setDraft(roster.includes(id) ? roster.filter((x) => x !== id) : roster.length < ROSTER ? [...roster, id] : roster)
  }
  const save = async (el: HTMLElement) => {
    if (!me || problem) return
    const pick = { week, voter: me, players: roster }
    setStatus("saving")
    const ok = await saveFantasy(client, pick)
    setStatus(ok ? "saved" : "refused")
    if (ok) {
      setPicks((cur) => [...cur.filter((p) => !(p.week === week && p.voter === me)), pick])
      setDraft(null)
      pulse(el)
    }
    refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <Users aria-hidden className="size-4 text-accent" /> Weekly fantasy
        </CardTitle>
        <Hint
          text={`Pick ${ROSTER} players under the ${money(CAP)} cap each week (Monday to Sunday), never yourself. Everyone can pick the same players. Every game they play that week scores: ${SCORING.win} for a win and a point a point, plus in filmed games ${SCORING.ast} an assist, ${SCORING.reb} a rebound, ${SCORING.stl} a steal or block and ${SCORING.tov} a turnover. Salaries are set before the week from each player's recent games, and for anyone with few or none, from last summer's power ranking and results. Picks close at the week's first basket.`}
        />
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {preview && <PreviewNote what={fantasyOpen(state) ? undefined : "Weekly fantasy opens for everyone the week before opening night's week."} />}
        <section aria-label="Your picks" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className="font-semibold">Week of {formatDateDisplay(week)}</h3>
            <span className={cn("text-xs tabular-nums", left < 0 ? "font-semibold text-destructive" : "text-muted-foreground")}>
              {money(cost)} of {money(CAP)}, {left < 0 ? `${money(-left)} over` : `${money(left)} left`}
            </span>
          </div>
          {!me ? (
            <p className="text-xs text-muted-foreground">Pick who you are at the top of the page to play.</p>
          ) : (
            <>
              <ul className="flex flex-col gap-1.5" aria-label="Players and salaries">
                {shown.map(([id, s]) => {
                  const on = roster.includes(id)
                  const full = !on && roster.length >= ROSTER
                  const n = takers(id)
                  return (
                    <li key={id}>
                      <Button variant="outline" aria-pressed={on} disabled={full} onClick={() => toggle(id)}
                        className={cn("h-auto w-full justify-between gap-2 whitespace-normal py-1.5 text-left", on && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}>
                        <span className="flex min-w-0 items-center gap-2">
                          <PlayerAvatar id={id} name={playerName(state, id)} size="sm" />
                          <span className="min-w-0">
                            <span className="font-medium">{playerName(state, id)}</span>
                            <span className={cn("block text-xs", on ? "text-primary-foreground/90" : "text-muted-foreground")}>
                              {s.basis === "none" ? "new" : `${pts(Math.round(s.perGame * 10) / 10)} a game${s.basis === "record" ? ", from last summer" : ""}`}
                              {comingIds.has(id) && ", said they're in"}
                              {n > 0 && `, picked by ${n}`}
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold tabular-nums">{money(s.salary)}</span>
                      </Button>
                    </li>
                  )
                })}
              </ul>
              {shown.length < pool.length && (
                <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll(true)}>Show all {pool.length} players</Button>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button disabled={!!problem || !changed || status === "saving"} onClick={(e) => void save(e.currentTarget)}>
                  {status === "saving" ? "Saving…" : saved ? "Save the changes" : `Save my ${ROSTER}`}
                </Button>
                {roster.length > 0 && problem && <span className="text-xs text-muted-foreground">{problem}</span>}
                {status === "saved" && <span className="text-xs text-muted-foreground" role="status">Saved.</span>}
              </div>
              {status === "refused" && <p role="alert" className="text-xs text-destructive">That did not save: the week's first basket is in, or these picks were made on another phone.</p>}
            </>
          )}
        </section>
        <ThisWeek state={state} picks={picks} week={current} locked={locked} />
        {example && example.week !== current && <ThisWeek state={state} picks={picks} week={example.week} locked title={`Example: week of ${formatDateDisplay(example.week)}`} />}
        <SeasonTable state={state} picks={picks} />
      </CardContent>
    </Card>
  )
}

function ThisWeek({ state, picks, week, locked, title = "This week" }: { state: PooleanState; picks: FantasyPick[]; week: string; locked: boolean; title?: string }) {
  const rows = useMemo(() => weekScores(state, week, picks), [state, week, picks])
  if (!rows.length) return null
  if (!locked)
    return <p className="text-xs text-muted-foreground">{rows.length} {rows.length === 1 ? "roster" : "rosters"} in for this week. They show here once the first basket is in.</p>
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h3 className="font-semibold">{title}</h3>
      <ol className="flex flex-col gap-1">
        {rows.map((r, i) => (
          <li key={r.voter} className="flex items-baseline justify-between gap-2">
            <span className="min-w-0">
              <span className="tabular-nums text-muted-foreground">{i + 1}.</span> <span className="font-medium">{voterName(state, r.voter)}</span>
              <span className="block text-xs text-muted-foreground">
                {r.over ? "Over the cap, so it scores nothing" : r.players.map((p) => `${playerName(state, p.id)} ${pts(p.pts)}`).join(", ")}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{pts(r.total)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function SeasonTable({ state, picks }: { state: PooleanState; picks: FantasyPick[] }) {
  const rows = useMemo(() => standings(state, picks), [state, picks])
  if (!rows.length || rows.every((r) => r.total === 0)) return null
  return (
    <section aria-label="Season" className="flex flex-col gap-1.5">
      <h3 className="font-semibold">The season</h3>
      <ol className="flex flex-col gap-1">
        {rows.map((r, i) => (
          <li key={r.voter} className="flex items-baseline justify-between gap-2">
            <span className="min-w-0">
              <span className="tabular-nums text-muted-foreground">{i + 1}.</span> <span className="font-medium">{voterName(state, r.voter)}</span>
              <span className="block text-xs text-muted-foreground">
                {r.weeks} {r.weeks === 1 ? "week" : "weeks"}{r.weeksWon > 0 && `, won ${r.weeksWon}`}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{pts(r.total)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** On the live screens: your three this week and your running score, while the game is on. */
export function LiveFantasy({ state, game }: { state: PooleanState; game: Game }) {
  const { picks } = useFantasy()
  const who = useWho()
  const me = myPlayerId(who, state.players)
  const week = weekOf(game.date || today())
  const row = useMemo(() => (me ? weekScores(state, week, picks).find((r) => r.voter === me) : undefined), [state, week, picks, me])
  if (!row || game.test) return null
  const inGame = row.players.filter((p) => game.teamA.includes(p.id) || game.teamB.includes(p.id))
  return (
    <p className="rounded-md border px-3 py-2 text-sm">
      <span className="font-semibold">Your fantasy week: {pts(row.total)}</span>
      <span className="block text-xs text-muted-foreground">
        {row.over ? "Your roster is over the cap, so it scores nothing." : row.players.map((p) => `${playerName(state, p.id)} ${pts(p.pts)}`).join(", ")}
        {!row.over && inGame.length > 0 && `. In this game: ${inGame.map((p) => playerName(state, p.id)).join(" and ")}.`}
      </span>
    </p>
  )
}
