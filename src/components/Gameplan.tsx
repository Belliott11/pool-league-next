import { useMemo, useState } from "react"
import { Target } from "lucide-react"
import { PlaysToWatch } from "@/components/FilmRoom"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { basics, gameplan, opponentsTonight, planned, THIN, tipPlays, watchLabel, yourShots, type Plan, type Tip } from "@/lib/gameplan"
import { myPlayerId, useWho } from "@/lib/identity"
import { liveOpenForVotes } from "@/lib/pickem"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { Game, PooleanState } from "@/lib/types"

// Gameplan (src/lib/gameplan.ts): how to play one person, each thing to do with its number. On a player's Matchups tab it is about that
// player; on your own it has a picker. On the live screens, until the first basket, it is tonight's opponents for whoever this phone is.

const NOTE = `From every filmed game, whatever the Filters, the latest summer counting double. A tendency, not a promise; in italics under ${THIN} filmed shots.`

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
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Opponent">
      {ids.map((id) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}
          className={cn("min-h-9 rounded-md border px-3 text-sm", id === value ? "border-2 border-accent font-bold" : "text-muted-foreground")}>
          {playerName(state, id)}
        </button>
      ))}
    </div>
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

export function GameplanCard({ state, pid }: { state: PooleanState; pid: string }) {
  const me = myPlayerId(useWho(), state.players)
  const mine = me === pid
  const list = useMemo(() => (mine ? planned(state, pid) : []), [state, pid, mine])
  const [picked, setPicked] = useState("")
  const plan = useMemo(() => (mine ? null : gameplan(state, pid, me)), [state, pid, me, mine])
  const shown = mine ? (list.find((p) => p.id === picked) ?? list[0] ?? null) : plan
  const own = useMemo(() => (mine ? yourShots(state, pid) : []), [state, pid, mine])
  if (!shown) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{mine ? "Gameplan" : `How to play ${playerName(state, pid)}`}</CardTitle>
        <Hint className="text-sm" text={NOTE} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {mine && <Picker state={state} ids={list.map((p) => p.id)} value={shown.id} onChange={setPicked} />}
        <PlanBody key={shown.id} state={state} plan={shown} />
        <Tips state={state} title="Your own shots" tips={own} />
        {mine && <Anyone state={state} />}
      </CardContent>
    </Card>
  )
}

export function LiveGameplan({ state, game }: { state: PooleanState; game: Game }) {
  const me = myPlayerId(useWho(), state.players)
  const open = liveOpenForVotes(game)
  const tonight = useMemo(() => {
    if (!me || !open) return null
    const { ids, yours } = opponentsTonight(state, game, me)
    return { yours, plans: ids.map((id) => gameplan(state, id, me)).filter((p): p is Plan => p !== null) }
  }, [state, game, me, open])
  const [picked, setPicked] = useState("")
  if (!tonight?.plans.length) return null
  const shown = tonight.plans.find((p) => p.id === picked) ?? tonight.plans[0]
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3" aria-label="Your gameplan">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Target aria-hidden className="size-4 text-accent" /> Your gameplan
      </h3>
      <p className="text-xs text-muted-foreground">
        {tonight.yours === shown.id ? `${playerName(state, shown.id)} is the best matchup for you to guard. ` : ""}From every filmed game. Gone at the first basket.
      </p>
      {tonight.plans.length > 1 && <Picker state={state} ids={tonight.plans.map((p) => p.id)} value={shown.id} onChange={setPicked} />}
      <PlanBody key={shown.id} state={state} plan={shown} />
      <Anyone state={state} />
    </section>
  )
}
