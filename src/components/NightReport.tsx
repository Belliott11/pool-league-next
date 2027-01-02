import { GradeStamp } from "@/components/GradeStamp"
import { forPlayer } from "@/lib/pronouns"
import { useEffect, useMemo, useRef, useState } from "react"
import { spotlight } from "@/lib/feel"
import { Hint } from "@/components/Hint"
import { ChevronRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FocusLine } from "@/components/FocusCard"
import { PlaysToWatch } from "@/components/FilmRoom"
import { formatDateDisplay, signed } from "@/lib/format"
import { myPlayerId, useWho } from "@/lib/identity"
import { followWords, nightGrade, nightReport, nightsOf, playLine } from "@/lib/nightReport"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import { tipPlays, verdictOf, watchLabel } from "@/lib/gameplan"
import { callChecks, callRecord, planCheck } from "@/lib/planCheck"
import { callsFor, recordWords } from "@/lib/ownPlan"
import { lookedFor } from "@/lib/planLooks"
import { planLooks, useOwnCalls } from "@/lib/planLooksStore"
import type { PooleanState } from "@/lib/types"


// Did the plan work? (planCheck.ts): your own calls (ownPlan.ts) first, then what the Gameplan said about the night's opponents going in,
// against what happened. On your own page only, and only for the opponents whose plan you opened before the night (planLooks.ts).
function PlanChecks({ state, pid, date }: { state: PooleanState; pid: string; date: string }) {
  const calls = useOwnCalls()
  const { mine, rows, record } = useMemo(() => {
    const nights = nightsOf(state, pid), called = callsFor(calls, pid, date, nights)
    const mine = callChecks(state, pid, date, called)
    return {
      mine: mine.map((c) => ({ ...c, film: tipPlays(state, c.check?.plays ?? []) })),
      rows: planCheck(state, pid, date, lookedFor(planLooks(), pid, date, nights), new Set(mine.map((c) => `${c.them}|${c.id}`))).map((c) => ({ ...c, film: tipPlays(state, c.plays) })),
      record: mine.length ? recordWords(callRecord(state, pid, nights.filter((d) => d <= date).map((d) => ({ date: d, calls: callsFor(calls, pid, d, nights) })))) : "",
    }
  }, [state, pid, date, calls])
  if (!rows.length && !mine.length) return null
  const verdict = (worked: boolean | null) => <span className={cn("font-semibold", worked === true ? "text-pos" : worked === false ? "text-neg" : "text-muted-foreground")}>{verdictOf(worked)}.</span>
  const whose = (text: string) => <span className="block text-xs font-semibold text-muted-foreground">{text}</span>
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Did the plan work?</h4>
      <ul className="flex flex-col gap-2">
        {mine.map((c) => (
          <li key={`you|${c.them}|${c.id}`}>
            {whose(c.agreed ? "You and the numbers" : "Your call")}
            <span className="font-medium">{playerName(state, c.them)}: {c.say}.</span>{" "}
            {c.check ? verdict(c.check.worked) : <span className="font-semibold text-muted-foreground">Too few to tell.</span>}
            {c.check && <span className="block text-muted-foreground">{c.check.text}</span>}
            <PlaysToWatch state={state} plays={c.film} label={watchLabel(c.film.length)} />
          </li>
        ))}
        {rows.map((c) => (
          <li key={`${c.them}|${c.id}`}>
            {mine.length > 0 && whose("The numbers")}
            <span className="font-medium">{playerName(state, c.them)}: {c.say}.</span>{" "}
            {verdict(c.worked)}
            <span className="block text-muted-foreground">{c.text}</span>
            <PlaysToWatch state={state} plays={c.film} label={watchLabel(c.film.length)} />
          </li>
        ))}
      </ul>
      {record && <p className="font-medium">{record}</p>}
      <Hint className="text-xs" text="Only the plans you opened before the night, as they read going in, against the games that player was on the other team. One night is a small sample." />
    </div>
  )
}

// A player's filmed night, graded (nightReport.ts), near the top of their page: the last one, or any earlier one from the picker. "Your
// night" on your own page.
export function NightReportCard({ state, pid }: { state: PooleanState; pid: string }) {
  const me = myPlayerId(useWho(), state.players)
  const nights = useMemo(() => nightsOf(state, pid), [state, pid])
  const [picked, setPicked] = useState<{ pid: string; date: string } | null>(null)
  const date = picked?.pid === pid && nights.includes(picked.date) ? picked.date : nights[0]
  const own = me === pid
  // On someone else's page the card starts folded with only the grade showing, so the rest (the plays, the film, the form line) is worked
  // out and drawn the first time it is opened (2026-12-13).
  const [opened, setOpened] = useState<string | null>(null)
  const full = own || opened === pid
  const r = useMemo(() => (date && full ? nightReport(state, pid, date) : null), [state, pid, date, full])
  const quick = useMemo(() => (date && !full ? nightGrade(state, pid, date) : null), [state, pid, date, full])
  const name = (id: string) => playerName(state, id)
  // Your newest grade, the first time this phone sees it: the screen dims around it for a moment (2026-12-16).
  const stamp = useRef<HTMLSpanElement>(null)
  const fresh = own && r?.grade && r.date === nights[0] ? r.date : null
  useEffect(() => {
    if (!fresh || !stamp.current) return
    const key = "pooleanGradeSpotlight"
    try {
      if (localStorage.getItem(key) === fresh) return
    } catch {
      return
    }
    const el = stamp.current
    // After the stamp has landed, and only while it is on screen (else the next visit tries again).
    const id = setTimeout(() => {
      const box = el.getBoundingClientRect()
      if (box.bottom <= 0 || box.top >= window.innerHeight) return
      try {
        localStorage.setItem(key, fresh)
      } catch {
        return
      }
      spotlight(el)
    }, 450)
    return () => clearTimeout(id)
  }, [fresh])
  if (!full) {
    if (!quick) return null
    return (
      <details className="group rounded-xl border bg-card" data-night-report onToggle={(e) => e.currentTarget.open && setOpened(pid)}>
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
          <span className="chyron flex-1 font-display text-base font-bold">{`${name(pid)}'s ${quick.date === nights[0] ? "last " : ""}night: ${formatDateDisplay(quick.date)}`}</span>
          {quick.grade && <span className={cn("font-display text-xl font-bold group-open:hidden", quick.grade.startsWith("A") ? "text-pos" : "")}>{quick.grade}</span>}
        </summary>
      </details>
    )
  }
  if (!r) return null
  const record = `${r.wins}-${r.losses}`
  const title = `${own ? "Your night" : `${name(pid)}'s ${r.date === nights[0] ? "last " : ""}night`}: ${formatDateDisplay(r.date)}`
  const body = (
      <div className="flex flex-col gap-3 text-sm">
        {nights.length > 1 && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Night
            <select className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={r.date} onChange={(e) => setPicked({ pid, date: e.target.value })}>
              {nights.map((d, i) => (
                <option key={d} value={d}>
                  {formatDateDisplay(d)}
                  {i === 0 ? " (last)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {own && <FocusLine key={`f-${r.date}`} state={state} pid={pid} date={r.date} />}
        <div className="flex items-center gap-4">
          {r.grade && (
            <span ref={stamp} className="inline-block">
              <GradeStamp key={r.date} grade={r.grade} className="font-display text-5xl font-bold" />
            </span>
          )}
          <p>
            {record} with {r.points} {r.points === 1 ? "point" : "points"}, and {signed(r.added)} points added a game
            {r.usual !== null ? (
              <>
                {" "}against {own ? "your" : forPlayer(pid, "their")} usual {signed(r.usual)}
                {r.bar !== null && r.bar !== r.usual ? <> (the bar for a B: {signed(r.bar)}, a small step up)</> : null}
                {r.twoWay !== null && r.twoUsual !== null && (
                  <>
                    , and a Two-Way of {signed(r.twoWay)} against {own ? "your" : forPlayer(pid, "their")} usual {signed(r.twoUsual)}
                  </>
                )}
                .
              </>
            ) : (
              <>. {own ? "Your" : forPlayer(pid, "Their")} first filmed night: a grade comes after the next one.</>
            )}
          </p>
        </div>
        {r.followUp && (
          <p>
            <span className="text-muted-foreground">Since last time: </span>
            {followWords(r.followUp, formatDateDisplay)}
          </p>
        )}
        {own && <PlanChecks key={r.date} state={state} pid={pid} date={r.date} />}
        {r.best && (
          <div className="flex flex-col gap-1">
            <p>
              <span className="text-muted-foreground">Best play: </span>
              {playLine(r.best, name)}
            </p>
            <PlaysToWatch state={state} plays={[r.best]} label="Watch it" />
          </div>
        )}
        {r.fix && (
          <div className="flex flex-col gap-1">
            <p>
              <span className="text-muted-foreground">One to fix: </span>
              {playLine(r.fix, name)}
            </p>
            <PlaysToWatch state={state} plays={[r.fix]} label="Watch it" />
            {r.watch && r.date === nights[0] && (
              <p className="text-xs text-muted-foreground">
                The next filmed night&apos;s report checks {own ? "your" : forPlayer(pid, "their")} {r.watch}.
              </p>
            )}
          </div>
        )}
        {r.closeMiss && (
          <div className="flex flex-col gap-1">
            <p>
              <span className="text-muted-foreground">Close one to finish: </span>
              {playLine(r.closeMiss, name)}
            </p>
            <PlaysToWatch state={state} plays={[r.closeMiss]} label="Watch it" />
          </div>
        )}
        {r.formBefore !== null && r.formAfter !== null && (
          <p>
            <span className="text-muted-foreground">Form rating: </span>
            {signed(r.formBefore)} to {signed(r.formAfter)} points added a game.
          </p>
        )}
        {r.gameOfNight && (
          <p>
            <span className="text-muted-foreground">Also: </span>
            {own ? "you were" : `${name(pid)} was`} in the{" "}
            <a className="underline" href={`#/games/game/${encodeURIComponent(r.gameOfNight)}`}>
              game of the night
            </a>
            .
          </p>
        )}
        {r.grade && (
          <Hint className="text-xs" text={<>
            Graded against {own ? "your" : forPlayer(pid, "their")} own level, never anyone else&apos;s: half on Points added against {own ? "your" : forPlayer(pid, "their")} form rating going in, half on Two-Way against {own ? "your" : forPlayer(pid, "their")} own Two-Way going in, allowing for how much any night swings by chance. Below the league average, the bar for a B sits a quarter of the way up toward it, so a B means a step forward. A+ is one of {own ? "your" : forPlayer(pid, "their")} best nights, C or D an off night.
          </>} />
        )}
      </div>
  )
  // Open on your own page; folded on everyone else's, with the grade on the folded line, so it does not push each tab down.
  if (!own)
    return (
      <details open className="group rounded-xl border bg-card" data-night-report>
        {/* Keeps the keyboard where it was: the folded card is swapped for this one on the first open. */}
        <summary ref={(el) => void (el && document.activeElement === document.body && opened === pid && el.focus({ preventScroll: true }))} className="flex cursor-pointer list-none items-center gap-2 p-4 [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
          <span className="chyron flex-1 font-display text-base font-bold">{title}</span>
          {r.grade && <span className={cn("font-display text-xl font-bold group-open:hidden", r.grade.startsWith("A") ? "text-pos" : "")}>{r.grade}</span>}
        </summary>
        <div className="p-4 pt-0">{body}</div>
      </details>
    )
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  )
}
