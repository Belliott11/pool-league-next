import { useCallback, useEffect, useMemo, useState } from "react"
import { Swords } from "lucide-react"
import { Hint } from "@/components/Hint"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { CHALLENGE_GROUPS, CHALLENGES, challengeDef, challengeRecords, challengeScore, challengeSeason, lastResults, onAlready, recordText, REFUSED, shownFor, type Challenge } from "@/lib/challengeCore"
import { answerChallenge, loadChallenges, sendChallenge } from "@/lib/challenges"
import { getClient } from "@/lib/cloud"
import { pulse } from "@/lib/feel"
import type { GoalKind } from "@/lib/goalDefs"
import { myPlayerId, useWho } from "@/lib/identity"
import { previewOn } from "@/lib/preview"
import { playerName } from "@/lib/players"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Challenges (src/lib/challengeCore.ts, asked 2027-01-01) under the summer goals on a player's page: on your own, the ones to answer, the
// ones waiting and the ones on, with "Challenge someone"; on anyone else's, the ones they are in, with "Challenge <name>".

function Side({ state, id, value, share, ahead }: { state: PooleanState; id: string; value: string; share: number; ahead: boolean }) {
  return (
    <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_3rem] items-center gap-2">
      <PlayerAvatar id={id} name={playerName(state, id)} className="size-7" />
      <div>
        <span className={cn("block truncate text-sm", ahead ? "font-bold" : "text-muted-foreground")}>{playerName(state, id)}</span>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full transition-[width] duration-500", ahead ? "bg-primary" : "bg-muted-foreground")} style={{ width: `${Math.round(share * 100)}%` }} />
        </div>
      </div>
      <span className={cn("text-right font-display text-lg tabular-nums", ahead && "font-bold")}>{value}</span>
    </div>
  )
}

export function Challenges({ state, pid }: { state: PooleanState; pid: string }) {
  const client = getClient()
  const me = myPlayerId(useWho(), state.players)
  const own = me === pid
  const season = challengeSeason(state)
  const [all, setAll] = useState<Challenge[] | null>(null)
  const [making, setMaking] = useState(false)
  const [to, setTo] = useState("")
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(() => (client ? loadChallenges(client).then((x) => x && setAll(x)) : undefined), [client])
  useEffect(() => void refresh(), [refresh])
  const name = (id: string) => playerName(state, id)
  // Whoever has played most recently first.
  const others = useMemo(() => {
    const last = new Map<string, string>()
    for (const g of state.games) for (const id of [...g.teamA, ...g.teamB]) if ((g.date ?? "") > (last.get(id) ?? "")) last.set(id, g.date)
    return state.players.filter((p) => p.id !== me).sort((a, b) => (last.get(b.id) ?? "").localeCompare(last.get(a.id) ?? "") || a.name.localeCompare(b.name))
  }, [state, me])
  if (!client || !all) return null
  const rows = shownFor(all, pid, season, own, lastResults(state))
  const record = challengeRecords(state, all).find((r) => r.id === pid)
  const rival = own ? to : pid
  if (!rows.length && !me) return null

  const act = async (c: Challenge, action: "accept" | "decline" | "withdraw" | "end", el: Element) => {
    setBusy(true)
    const ok = !previewOn() && (await answerChallenge(client, c.id, action))
    if (ok && action === "accept") pulse(el.closest('[data-slot="card"]'))
    setMsg(ok ? "" : "That did not save. It can only be changed from the phone or browser it was sent or accepted on.")
    await refresh()
    setBusy(false)
  }
  const send = async (kind: GoalKind) => {
    if (!me || !rival) return
    setBusy(true)
    const r = previewOn() ? "no" : await sendChallenge(client, season, me, rival, kind)
    setMsg(r === "ok" ? `Sent. It is waiting for ${name(rival)} here and in the app.` : REFUSED[r] ?? REFUSED.no)
    if (r === "ok") {
      setMaking(false)
      setTo("")
    }
    await refresh()
    setBusy(false)
  }
  return (
    <Card id="challenges-card">
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
            <Swords aria-hidden className="size-4 text-accent" /> {own ? "Your challenges" : `${name(pid)}'s challenges`}
            {record && <span className="font-normal tabular-nums">{recordText(record)}</span>}
          </h2>
          {me && !making && <Button size="sm" variant="outline" onClick={() => (setMaking(true), setMsg(""))}>{own ? "Challenge someone" : `Challenge ${name(pid)}`}</Button>}
        </div>
        {!rows.length && !making && <p className="text-sm text-muted-foreground">{own ? `Pick somebody and a number to beat them on in summer ${season}. Once they accept, both pages show who is ahead.` : "None going yet."}</p>}
        {rows.map((c) => {
          const what = challengeDef(c.kind)!.what
          if (c.status === "open") {
            const mine = c.from === pid
            return (
              <div key={c.id} className="flex flex-col gap-2 rounded-md border p-3">
                <p className="text-sm">{mine ? <>You challenged <b>{name(c.to)}</b>: {what.toLowerCase()} in summer {c.season}. Waiting for an answer.</> : <><b>{name(c.from)}</b> challenges you: {what.toLowerCase()} in summer {c.season}.</>}</p>
                <div className="flex gap-2">
                  {mine ? <Button size="sm" variant="outline" disabled={busy} onClick={(e) => void act(c, "withdraw", e.currentTarget)}>Take it back</Button> : <>
                    <Button size="sm" disabled={busy} onClick={(e) => void act(c, "accept", e.currentTarget)}>Accept</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={(e) => void act(c, "decline", e.currentTarget)}>Turn it down</Button>
                  </>}
                </div>
              </div>
            )
          }
          const s = challengeScore(state, c, name)
          return (
            <div key={c.id} className="flex flex-col gap-2 rounded-md border p-3">
              <p className="text-sm font-semibold">{what}, summer {c.season}</p>
              <Side state={state} id={c.from} value={s.shown[0]} share={s.share[0]} ahead={s.leader === c.from} />
              <Side state={state} id={c.to} value={s.shown[1]} share={s.share[1]} ahead={s.leader === c.to} />
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{s.line}</p>
                {own && !s.final && <Button size="sm" variant="ghost" disabled={busy} onClick={(e) => void act(c, "end", e.currentTarget)}>Call it off</Button>}
              </div>
            </div>
          )
        })}
        {making && me && (
          <div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
            {own && (
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Who
                <select className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" value={to} onChange={(e) => setTo(e.target.value)}>
                  <option value="">Pick a player</option>
                  {others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            {rival && CHALLENGE_GROUPS.map((g) => (
              <div key={g}>
                <p className="mb-1 text-xs text-muted-foreground">{g}</p>
                <div className="flex flex-wrap gap-1.5">
                  {CHALLENGES.filter((x) => x.group === g).map((x) => {
                    const on = onAlready(all, me, rival, x.kind, season)
                    return <Button key={x.kind} size="sm" variant="outline" disabled={busy || on} onClick={() => void send(x.kind)}>{x.what}{on ? " (on already)" : ""}</Button>
                  })}
                </div>
              </div>
            ))}
            <Hint className="text-xs" text={`A tap sends it. It counts from the day ${rival ? name(rival) : "they"} accepts, over every filmed game (games won counts every result), until October 1.`} />
            <Button size="sm" variant="ghost" className="self-start" onClick={() => setMaking(false)}>Cancel</Button>
          </div>
        )}
        <p role="status" className={cn("text-sm", !msg && "hidden")}>{msg}</p>
      </CardContent>
    </Card>
  )
}
