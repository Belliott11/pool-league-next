import { useEffect, useMemo, useState } from "react"
import { PartyPopper } from "lucide-react"
import { Chips } from "@/components/Chips"
import { Against } from "@/components/Gameplan"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { challengeDef, type Challenge } from "@/lib/challengeCore"
import { loadChallenges } from "@/lib/challenges"
import { getClient } from "@/lib/cloud"
import { today } from "@/lib/fantasy"
import { gameplan } from "@/lib/gameplan"
import { myPlayerId, useWho } from "@/lib/identity"
import { partyToday } from "@/lib/partyToday"
import { useFocus, useOwnCalls } from "@/lib/planLooksStore"
import { playerName } from "@/lib/players"
import { useReplies, whoIsComing } from "@/lib/rsvpReplies"
import type { PooleanState } from "@/lib/types"

// The party day card (src/lib/partyToday.ts, asked 2027-01-02): first on the Games home on the day of a party, for someone who has said who
// they are. Who is coming is the night's answers here and everyone already in a game today; a party booked in Poolean shares only its time.
export default function PartyDayCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const me = myPlayerId(useWho(), state.players)
  return me ? <Body state={state} me={me} onOpenPlayer={onOpenPlayer} /> : null
}

function Body({ state, me, onOpenPlayer }: { state: PooleanState; me: string; onOpenPlayer: (id: string) => void }) {
  const day = today()
  const picks = useFocus(me)
  const calls = useOwnCalls()
  const [replies] = useReplies(day)
  const [challenges, setChallenges] = useState<Challenge[]>([])
  const [open, setOpen] = useState("")
  useEffect(() => {
    const client = getClient()
    let on = true
    if (client) void loadChallenges(client).then((x) => on && x && setChallenges(x))
    return () => void (on = false)
  }, [])
  const t = useMemo(() => {
    const said = whoIsComing(state.rsvps?.find((r) => r.date === day)?.playerIds ?? [], replies)
    const played = state.games.filter((g) => g.date === day && !g.test).flatMap((g) => [...g.teamA, ...g.teamB])
    return partyToday(state, me, { coming: [...said, ...played], picks, calls, challenges, name: (id) => playerName(state, id), day })
  }, [state, me, day, picks, calls, challenges, replies])
  const plan = useMemo(() => (open ? gameplan(state, open, me) : null), [state, open, me])
  const name = (id: string) => playerName(state, id)
  // Someone just called stays up while their plan is being read.
  const shown = open && !t.toCall.includes(open) ? [open, ...t.toCall] : t.toCall
  if (replies.some((r) => r.player === me && !r.going)) return null
  return (
    <Card id="party-day" className="border-2 border-gold">
      <CardContent className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><PartyPopper aria-hidden className="size-5 text-gold" /> Party today</h2>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-sm"><span className="block text-muted-foreground">Your one thing</span><b className="font-display text-base">{t.focus?.name ?? "Not chosen yet"}</b></p>
          {!t.focus && <Button size="sm" variant="outline" onClick={() => onOpenPlayer(me)}>Choose one</Button>}
        </div>
        {t.challenges.length > 0 && (
          <div>
            <p className="text-sm text-muted-foreground">Your challenges</p>
            <ul className="mt-1 flex flex-col gap-2">
              {t.challenges.map(({ c, rival, s, here }) => (
                <li key={c.id} className="flex items-center gap-2 text-sm">
                  <PlayerAvatar id={rival} name={name(rival)} className="size-7" />
                  <span className="min-w-0 flex-1"><b>{name(rival)}</b>{here ? ", coming today" : ""}<span className="block text-muted-foreground">{challengeDef(c.kind)!.what}. {s.leader === me ? "You are ahead." : s.line}</span></span>
                  <span className="font-display text-base font-bold tabular-nums">{c.from === me ? `${s.shown[0]} to ${s.shown[1]}` : `${s.shown[1]} to ${s.shown[0]}`}</span>
                </li>
              ))}
            </ul>
            {t.more > 0 && <p className="mt-1 text-sm text-muted-foreground">And {t.more} more on your page.</p>}
          </div>
        )}
        {shown.length > 0 ? (
          <div>
            <p className="mb-1.5 text-sm text-muted-foreground">{t.toCall.length ? "Coming, and no call from you yet. What will work against them?" : "Everyone coming is called."}</p>
            <Chips label="Make a call" options={shown.map((id) => ({ key: id, label: name(id) }))} picked={open ? [open] : []} onPick={(id) => setOpen(id === open ? "" : id)} />
            {plan && <div className="mt-3 flex flex-col gap-3"><Against key={plan.id} state={state} me={me} plan={plan} /></div>}
          </div>
        ) : t.called > 0 ? <p className="text-sm text-muted-foreground">You have made a call on everyone coming. Your night report checks them.</p> : null}
      </CardContent>
    </Card>
  )
}
