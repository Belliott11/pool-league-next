import { useMemo, useState } from "react"
import { Crosshair } from "lucide-react"
import { Chips } from "@/components/Chips"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { pulse } from "@/lib/feel"
import { askAgain, FOCUS_GROUPS, FOCUSES, focusDef, focusFrom, focusNight, RESULT_WORDS, type FocusKey } from "@/lib/focus"
import { formatDateDisplay } from "@/lib/format"
import { myPlayerId, useWho } from "@/lib/identity"
import { nightsOf } from "@/lib/nightReport"
import { chooseFocus, useFocus } from "@/lib/planLooksStore"
import { workOnLabels } from "@/lib/playerGlance"
import { cn } from "@/lib/utils"
import type { PooleanState } from "@/lib/types"

// Your one thing (src/lib/focus.ts, asked 2027-01-01): what you chose to work on. On your own page only, and kept on this phone.

/** The night report's first line on your own page: how your one thing went that night. */
export function FocusLine({ state, pid, date }: { state: PooleanState; pid: string; date: string }) {
  const picks = useFocus(pid)
  const r = useMemo(() => focusNight(state, pid, picks, date), [state, pid, picks, date])
  if (!r) return null
  return (
    <div>
      <h4 className="font-semibold">Your one thing</h4>
      <p>
        <span className="font-medium">{focusDef(r.key)!.name}.</span>{" "}
        <span className={cn("font-semibold", r.result === "better" ? "text-pos" : r.result === "notYet" ? "text-neg" : "text-muted-foreground")}>{RESULT_WORDS[r.result]}.</span>
        {r.streak > 1 && <span className="font-semibold text-pos"> {r.streak} nights in a row.</span>}
        <span className="block text-muted-foreground">{r.text}</span>
      </p>
    </div>
  )
}

export function FocusCard({ state, pid, scouted = state }: { state: PooleanState; pid: string; scouted?: PooleanState }) {
  const own = myPlayerId(useWho(), state.players) === pid
  return own ? <Body state={state} pid={pid} scouted={scouted} /> : null
}

function Body({ state, pid, scouted }: { state: PooleanState; pid: string; scouted: PooleanState }) {
  const picks = useFocus(pid)
  const [picking, setPicking] = useState(false)
  const now = focusDef(picks.at(-1)?.key ?? "")
  const last = useMemo(() => nightsOf(state, pid)[0], [state, pid])
  const ask = askAgain(picks, last)
  const idea = useMemo(() => focusFrom(workOnLabels(scouted, pid)), [scouted, pid])
  const choose = (key: FocusKey | "", el: Element) => {
    chooseFocus(pid, key)
    setPicking(false)
    if (key) pulse(el.closest('[data-slot="card"]'))
  }
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
          <Crosshair aria-hidden className="size-4 text-accent" /> Your one thing
        </h2>
        {!picking && (now ? (
          <div>
            <p className="font-display text-xl font-bold">{now.name}</p>
            <p className="text-sm text-muted-foreground">{ask ? `You had a night since you chose this (${formatDateDisplay(last!)}). Keep it or change it?` : "On for your next night. Your night report will open with how it went."}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Choose one thing to work on. Your next night report will open with how it went. Only you see it.</p>
        ))}
        {picking ? (
          <>
            {idea && <div><p className="mb-1 text-xs text-muted-foreground">From your scouting report</p><Chips label="Suggested" options={[{ key: idea, label: focusDef(idea)!.name }]} picked={now ? [now.key] : []} onPick={(k) => choose(k, document.activeElement ?? document.body)} /></div>}
            {FOCUS_GROUPS.map((g) => (
              <div key={g}>
                <p className="mb-1 text-xs text-muted-foreground">{g}</p>
                <Chips label={g} options={FOCUSES.filter((f) => f.group === g && f.key !== idea).map((f) => ({ key: f.key, label: f.name }))} picked={now ? [now.key] : []} onPick={(k) => choose(k, document.activeElement ?? document.body)} />
              </div>
            ))}
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setPicking(false)}>Cancel</Button>
              {now && <Button size="sm" variant="ghost" onClick={(e) => choose("", e.currentTarget)}>Stop working on one</Button>}
            </div>
          </>
        ) : (
          <div className="flex gap-2">
            {ask && now && <Button size="sm" onClick={(e) => choose(now.key, e.currentTarget)}>Keep it</Button>}
            <Button size="sm" variant="outline" onClick={() => setPicking(true)}>{now ? "Change it" : "Choose one"}</Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
