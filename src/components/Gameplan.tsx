import { useEffect, useMemo, useState, type ReactNode } from "react"
import { ChevronRight, Target } from "lucide-react"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Chips } from "@/components/Chips"
import { Button } from "@/components/ui/button"
import { Hint } from "@/components/Hint"
import { basics, gameplan, opponentsTonight, planned, THIN, tipPlays, watchLabel, yourShots, type Plan, type Tip } from "@/lib/gameplan"
import { myPlayerId, useWho } from "@/lib/identity"
import { liveOpenForVotes } from "@/lib/pickem"
import { nightsOf } from "@/lib/nightReport"
import { CALL_GROUPS, calledIt, CALLS, MAX_CALLS, standing, toggleCall } from "@/lib/ownPlan"
import { makeCalls, markLook, useOwnCalls } from "@/lib/planLooksStore"
import { playerName } from "@/lib/players"
import { forPlayer } from "@/lib/pronouns"
import { cn } from "@/lib/utils"
import type { Game, PooleanState } from "@/lib/types"

// Gameplan (src/lib/gameplan.ts): how to play one person, each thing to do with its number. On a player's Matchups tab it is about that
// player; on your own it has a picker. On the live screens, until the first basket, it is tonight's opponents for whoever this phone is.
// Always closed until somebody opens it, and opening one is what makes the next night report check it (planLooks.ts, asked 2027-01-01).

const NOTE = `Your next night report checks the plans you open. From every filmed game, whatever the Filters, the latest summer counting double. A tendency, not a promise; in italics under ${THIN} filmed shots.`

function Watch({ state, tip }: { state: PooleanState; tip: Tip }) {
  const plays = useMemo(() => tipPlays(state, tip.plays), [state, tip])
  return plays.length ? <div className="mt-1"><PlaysToWatch state={state} plays={plays} label={watchLabel(plays.length, tip.of)} /></div> : null
}

function Tips({ state, title, tips, thin }: { state: PooleanState; title: string; tips: Tip[]; thin?: boolean }) {
  if (!tips.length) return null
  return (
    <div>
      {title && <h4 className="text-sm font-semibold text-muted-foreground">{title}</h4>}
      <ul className="mt-1 flex flex-col gap-1.5">
        {tips.map((t) => (
          <li key={t.key} className={cn("text-sm", thin && "italic")}>
            <span className="font-semibold">{t.say}</span>
            <span className="block text-muted-foreground">{t.why}</span>
            <Watch state={state} tip={t} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function PlanBody({ state, plan }: { state: PooleanState; plan: Plan }) {
  const thin = plan.shots < THIN
  return (
    <div className="flex flex-col gap-3">
      {plan.changed && <p className="text-sm font-semibold">{plan.changed}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Tips state={state} title="On defense" tips={plan.stop} thin={thin} />
        <Tips state={state} title="On offense" tips={plan.score} thin={thin} />
      </div>
      {plan.between.length > 0 && <p className="text-sm text-muted-foreground">{plan.between.join(" ")}</p>}
    </div>
  )
}

function Picker({ state, ids, value, onChange }: { state: PooleanState; ids: string[]; value: string; onChange: (id: string) => void }) {
  return <Chips label="Opponent" options={ids.map((id) => ({ key: id, label: playerName(state, id) }))} picked={[value]} onPick={onChange} />
}

// Your call first (src/lib/ownPlan.ts, asked 2027-01-01): what you think will work, before the numbers. Locked once they have been seen,
// until your next filmed night. Skipping is one tap. Someone who has not said who they are goes straight to the numbers.
function CallFirst({ state, me, them, nights }: { state: PooleanState; me: string; them: string; nights: string[] }) {
  const [picked, setPicked] = useState<string[]>([])
  return (
    <div className="flex flex-col gap-3" data-call-first>
      <p className="text-sm"><b>Your call first.</b> What will work against {playerName(state, them)}? Pick up to {MAX_CALLS}, then see what the numbers say. Your night report checks both.</p>
      {CALL_GROUPS.map((g) => (
        <div key={g}>
          <p className="mb-1 text-xs text-muted-foreground">{g}</p>
          <Chips label={g} full={picked.length >= MAX_CALLS} options={CALLS.filter((c) => c.group === g).map((c) => ({ key: c.id, label: forPlayer(them, c.chip) }))} picked={picked} onPick={(id) => setPicked(toggleCall(picked, id))} />
        </div>
      ))}
      <Button size="sm" className="self-start" variant={picked.length ? "default" : "outline"} onClick={() => makeCalls(me, them, picked, nights)}>{picked.length ? "Lock it in" : "Skip, just show me"}</Button>
    </div>
  )
}

/** One opponent: your call, then the plan. */
export function Against({ state, me, plan }: { state: PooleanState; me: string | null | undefined; plan: Plan }) {
  const all = useOwnCalls()
  const nights = useMemo(() => (me ? nightsOf(state, me) : []), [state, me])
  const made = me ? standing(all, me, plan.id, nights) : null
  const shown = !me || !!made
  useLook(me, shown ? plan.id : null)
  if (!shown) return <CallFirst state={state} me={me} them={plan.id} nights={nights} />
  const mine = calledIt(plan, made?.calls ?? [])
  return (
    <>
      {mine && <p className="rounded-md border p-3 text-sm"><b>Your call:</b> {mine.said} <span className="text-muted-foreground">{mine.against}</span></p>}
      <PlanBody state={state} plan={plan} />
    </>
  )
}

const Anyone = ({ state }: { state: PooleanState }) => {
  const tips = useMemo(() => basics(state), [state])
  return tips.length ? (
    <details>
      <summary className="min-h-9 cursor-pointer py-1.5 text-sm font-semibold">Against anyone</summary>
      <Tips state={state} title="" tips={tips} />
    </details>
  ) : null
}

function Closed({ title, line, open, onOpen, children }: { title: ReactNode; line: string; open: boolean; onOpen: (open: boolean) => void; children: ReactNode }) {
  return (
    <details className="group rounded-xl border bg-card" data-gameplan open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span className="flex-1">
          <span className="chyron flex items-center gap-2 font-display text-base font-bold">{title}</span>
          <span className="block text-sm text-muted-foreground group-open:hidden">{line}</span>
        </span>
      </summary>
      {open && <div className="flex flex-col gap-4 p-4 pt-0">{children}</div>}
    </details>
  )
}

/** Note that this phone's player has this plan open. */
function useLook(me: string | null | undefined, them: string | null) {
  useEffect(() => {
    if (me && them && me !== them) markLook(me, them)
  }, [me, them])
}

export function GameplanCard({ state, pid }: { state: PooleanState; pid: string }) {
  const me = myPlayerId(useWho(), state.players)
  const mine = me === pid
  const [open, setOpen] = useState(false)
  const list = useMemo(() => (mine ? planned(state, pid) : []), [state, pid, mine])
  const [picked, setPicked] = useState("")
  const plan = useMemo(() => (mine ? null : gameplan(state, pid, me)), [state, pid, me, mine])
  // On your own page nobody is picked for you: a plan is opened by choosing who it is for.
  const shown = mine ? (list.find((p) => p.id === picked) ?? null) : plan
  const own = useMemo(() => (mine ? yourShots(state, pid) : []), [state, pid, mine])
  if (mine ? !list.length : !plan) return null
  return (
    <Closed title={mine ? "Gameplan" : `How to play ${playerName(state, pid)}`} line={me ? "Open it before a night and your night report says if it worked." : forPlayer(pid, "How to stop and score on them, with the number behind it.")} open={open} onOpen={setOpen}>
      <Hint className="text-sm" text={NOTE} />
      {mine && <Picker state={state} ids={list.map((p) => p.id)} value={shown?.id ?? ""} onChange={setPicked} />}
      {shown ? <Against key={shown.id} state={state} me={me} plan={shown} /> : <p className="text-sm text-muted-foreground">Pick who you are playing.</p>}
      <Tips state={state} title="Your own shots" tips={own} />
      {mine && <Anyone state={state} />}
    </Closed>
  )
}

export function LiveGameplan({ state, game }: { state: PooleanState; game: Game }) {
  const me = myPlayerId(useWho(), state.players)
  const canPlan = liveOpenForVotes(game)
  const [open, setOpen] = useState(false)
  const tonight = useMemo(() => {
    if (!me || !canPlan) return null
    const { ids, yours } = opponentsTonight(state, game, me)
    return { yours, plans: ids.map((id) => gameplan(state, id, me)).filter((p): p is Plan => p !== null) }
  }, [state, game, me, canPlan])
  const [picked, setPicked] = useState("")
  const shown = tonight?.plans.find((p) => p.id === picked) ?? tonight?.plans[0] ?? null
  if (!tonight || !shown) return null
  return (
    <Closed title={<><Target aria-hidden className="size-4 text-accent" /> Your gameplan</>} line="How to play tonight's opponents. Open it and your night report says if it worked." open={open} onOpen={setOpen}>
      <p className="text-xs text-muted-foreground">
        {tonight.yours === shown.id ? `${playerName(state, shown.id)} is the best matchup for you to guard. ` : ""}From every filmed game. Gone at the first basket.
      </p>
      {tonight.plans.length > 1 && <Picker state={state} ids={tonight.plans.map((p) => p.id)} value={shown.id} onChange={setPicked} />}
      <Against key={shown.id} state={state} me={me} plan={shown} />
      <Anyone state={state} />
    </Closed>
  )
}
