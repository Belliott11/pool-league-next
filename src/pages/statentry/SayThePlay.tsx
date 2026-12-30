import { Mic, Undo2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Hint } from "@/components/Hint"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { THREE_LINE } from "@/lib/court"
import { haptic } from "@/lib/haptics"
import { formatVideoTime } from "@/lib/legacy-core"
import { assignmentsAt } from "@/lib/matchupSets"
import { playerName } from "@/lib/players"
import { speechEngine, speechProblem, type Recognition } from "@/lib/speech"
import { undoLast } from "@/lib/statEntry"
import type { Game, PooleanState } from "@/lib/types"
import { asksFor, parsePlay, playLine, savePlay, type Ctx, type Play, type Spot } from "@/lib/voicePlay"
import type { Apply } from "./EventForm"
import { Chip, HalfCourt } from "./parts"

// Voice stat entry (voicePlay.ts): tap the court where the shot went up, which pauses the film and starts listening, then say the rest.
// A play with nothing missing saves itself after a short countdown; anything unsaid is asked for, to answer out loud or with a tap.
// The box takes the same sentence typed, or from the phone keyboard's own microphone where the browser cannot listen.

const WAIT = 2500 // ms before a complete play saves itself

type Open = { spot: Spot | null; time: number | null; play: Play | null }

export function SayThePlay({ state, game, apply, captureTime, filmPause, filmPlay }: { state: PooleanState; game: Game; apply: Apply; captureTime: () => number | null; filmPause: () => void; filmPlay: () => void }) {
  const [open, setOpen] = useState<Open | null>(null)
  const [listening, setListening] = useState(false)
  const [saving, setSaving] = useState(false) // the countdown is running
  const [note, setNote] = useState("")
  const [text, setText] = useState("")
  const [saved, setSaved] = useState("")
  const rec = useRef<Recognition | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const canListen = speechEngine() !== null
  const players = [...game.teamA, ...game.teamB].map((id) => ({ id, name: playerName(state, id) }))
  const ctxOf = (o: Open): Ctx => ({ game, players, spot: o.spot, guarding: (shooter) => [...assignmentsAt(game, o.time)].filter(([, on]) => on.includes(shooter)).map(([d]) => d), base: o.play })

  const hush = () => {
    const r = rec.current
    rec.current = null
    r?.abort()
    setListening(false)
  }
  const stopTimer = () => {
    clearTimeout(timer.current)
    setSaving(false)
  }
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      const r = rec.current
      rec.current = null
      r?.abort()
    },
    [],
  )

  const close = () => {
    hush()
    stopTimer()
    setOpen(null)
    setNote("")
    setText("")
    filmPlay()
  }
  const save = (o: Open) => {
    const { play } = o
    if (!play) return
    apply((g) => savePlay(g, play, o.spot, o.time))
    setSaved(playLine(play, ctxOf(o)))
    haptic("success")
    close()
  }
  // Shows a play: complete ones start the countdown, others ask, listening for the answer.
  const show = (o: Open, listenOn: boolean) => {
    stopTimer()
    setOpen(o)
    setNote("")
    setText("")
    if (!o.play) return
    if (!asksFor(o.play, ctxOf(o)).length) {
      hush()
      setSaving(true)
      timer.current = setTimeout(() => save(o), WAIT)
    } else if (listenOn) listen(o)
  }
  const take = (said: string[], o: Open, spoken: boolean) => {
    const heard = said.map((t) => parsePlay(t, ctxOf(o)))
    const good = heard.filter((h) => h.ok).sort((a, b) => a.asks.length - b.asks.length)[0]
    if (good) {
      haptic("light")
      return show({ ...o, play: good.play }, spoken)
    }
    haptic("warn")
    const first = heard[0]
    setNote(first && !first.ok ? first.why : "Did not catch that.")
    setText(said[0] ?? "")
  }
  const listen = (o: Open) => {
    const Rec = speechEngine()
    hush()
    if (!Rec) return
    const r = new Rec()
    r.lang = "en-US"
    r.interimResults = false
    r.continuous = false
    r.maxAlternatives = 5
    const mine = () => rec.current === r
    r.onresult = (e) => {
      if (!mine()) return
      rec.current = null // this one has been heard; what comes next listens afresh
      setListening(false)
      take(Array.from(e.results[0] ?? []).map((a) => a.transcript), o, true)
    }
    r.onerror = (e) => mine() && setNote(speechProblem(e.error))
    r.onend = () => {
      if (!mine()) return
      rec.current = null
      setListening(false)
    }
    rec.current = r
    try {
      r.start()
      setListening(true)
    } catch {
      rec.current = null
      setNote("Could not listen just now. Tap Say it.")
    }
  }

  const tapCourt = (spot: Spot | null) => {
    if (!spot) return
    haptic("tick")
    // A tap while a play is open moves its spot; the value follows the 3-point line.
    if (open) {
      const { play } = open
      const moved: Open = { ...open, spot, play: play?.kind === "shot" && play.points !== 1 ? { ...play, points: spot.y >= THREE_LINE ? 3 : 2 } : play }
      if (!play && text) {
        setOpen(moved)
        return take([text], moved, false)
      }
      show(moved, true)
      if (!play) listen(moved)
      return
    }
    begin({ spot, time: captureTime(), play: null })
  }
  const begin = (o: Open) => {
    filmPause()
    setSaved("")
    setNote("")
    setText("")
    setOpen(o)
    listen(o)
  }
  const typed = () => {
    if (!text.trim()) return
    hush()
    const o = open ?? { spot: null, time: captureTime(), play: null }
    if (!open) {
      filmPause()
      setSaved("")
      setOpen(o)
    }
    take([text.trim()], o, false)
  }

  const play = open?.play ?? null
  const asks = open && play ? asksFor(play, ctxOf(open)) : []
  const ask = asks[0]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <Mic aria-hidden className="size-4 text-accent" /> Say the play
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Hint text="Tap the court where the shot went up, then say the rest: “Zach good, off Ben, Ian heavy, catch and shoot” or “Adam drive, miss, Evan beat, Lukas rebound”. Say open when nobody guarded it, heave for a deep one, and out of bounds when it went out. For anything that is not a shot, tap the button and say “Alex bad pass, Zach steal” or “Ian fouls Ben”. Saying one thing changes only that part of the play on screen." />
        <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
          <HalfCourt plain value={open?.spot ?? null} onChange={tapCourt} />
          <div className="flex min-w-0 flex-col gap-3">
            {!open && (
              <Button type="button" variant="outline" className="h-12" onClick={() => begin({ spot: null, time: captureTime(), play: null })}>
                Turnover, steal or foul
              </Button>
            )}
            {open && (
              <div role="status" className="flex flex-col gap-2 rounded-lg border border-primary p-3">
                <p className="text-xs text-muted-foreground">
                  {open.time !== null ? `At ${formatVideoTime(open.time)}. ` : ""}
                  {listening ? "Listening." : saving ? "Saving." : ""}
                </p>
                {play ? <p className="text-lg leading-snug font-semibold">{playLine(play, ctxOf(open))}</p> : <p className="text-lg font-semibold">{open.spot ? "Who shot it, and what happened?" : "Who lost it, or who fouled?"}</p>}
                {saving && (
                  <span className="block h-1 overflow-hidden rounded bg-muted">
                    <span className="block h-full bg-primary motion-safe:animate-[shrink_2.5s_linear_forwards]" style={{ width: "100%" }} />
                  </span>
                )}
                {ask && (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm font-medium">{ask.q}</p>
                    <div className="flex flex-wrap gap-2">
                      {ask.options.map((x) => (
                        <Chip key={x.label} selected={false} onClick={() => show({ ...open, play: x.play }, true)}>
                          {x.label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}
                {note && <p className="text-sm text-muted-foreground">{note}</p>}
                <div className="flex flex-wrap gap-2">
                  {play && !asks.some((a) => a.must) && (
                    <Button type="button" className="h-11" onClick={() => save(open)}>
                      {asks.length ? "Save as it is" : "Save now"}
                    </Button>
                  )}
                  {canListen && !listening && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      onClick={() => {
                        stopTimer()
                        setNote("")
                        listen(open)
                      }}
                    >
                      <Mic aria-hidden /> {play ? "Fix it" : "Say it"}
                    </Button>
                  )}
                  <Button type="button" variant="ghost" className="h-11" onClick={close}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <Input
                value={text}
                onFocus={() => (stopTimer(), hush())}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && typed()}
                placeholder={play ? "Or type what to change" : "Or type the play"}
                aria-label="Type the play"
                autoCapitalize="off"
              />
              <Button type="button" variant="outline" disabled={!text.trim()} onClick={typed}>
                Read it
              </Button>
            </div>
            {!canListen && <p className="text-xs text-muted-foreground">This browser cannot listen. Tap the box and use the microphone on your phone&apos;s keyboard instead.</p>}
            {saved && !open && (
              <div role="status" className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">Saved: {saved}.</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    apply(undoLast)
                    setSaved("")
                  }}
                >
                  <Undo2 aria-hidden /> Undo
                </Button>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
