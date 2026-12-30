import { Mic, Pause, Pencil, Play as PlayIcon, Undo2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Hint } from "@/components/Hint"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { THREE_LINE } from "@/lib/court"
import { haptic } from "@/lib/haptics"
import { formatVideoTime } from "@/lib/legacy-core"
import { assignmentsAt } from "@/lib/matchupSets"
import { playerName } from "@/lib/players"
import { speechEngine, speechProblem, type Recognition } from "@/lib/speech"
import { recentEvents, undoLast, type EventRef } from "@/lib/statEntry"
import type { Game, PooleanState } from "@/lib/types"
import { asksFor, parsePlay, partsOf, playLine, playOf, replacePlay, savePlay, startPlay, type Ctx, type Play, type Spot } from "@/lib/voicePlay"
import type { Apply } from "./EventForm"
import { Chip, HalfCourt } from "./parts"

// Voice stat entry (voicePlay.ts): tap the court where the shot went up, which pauses the film and starts listening, then say the rest.
// A play with nothing missing saves itself after a short countdown; anything unsaid is asked for, to answer out loud or with a tap.
// Or no talking at all: tap the player, answer by tapping, and tap any part of the play on screen to change it (partsOf). The last plays
// saved open again the same way and are saved over in place (replacePlay).
// The box takes the same sentence typed, or from the phone keyboard's own microphone where the browser cannot listen.

const WAIT = 2500 // ms before a complete play saves itself

const RECENT = 5
const SPEEDS = [1, 0.5, 0.25]

type Kind = Play["kind"]
interface Open {
  kind: Kind // what was tapped to start it
  spot: Spot | null
  time: number | null
  play: Play | null
  hand?: boolean // being tapped in, so it stops listening after each answer
  held?: boolean // a part was changed by a tap, so it waits for Save
  ref?: EventRef // a play already saved, being changed
}

// The buttons beside the court for the recording above (a direct file only; YouTube has its own).
export interface Film {
  playing: boolean
  toggle: () => void
  skip: (seconds: number) => void
  speed: (rate: number) => void
  watch: (t: number) => void
}

const LISTEN_KEY = "pooleanSayListens"

export function SayThePlay({ state, game, apply, captureTime, filmPause, filmPlay, film }: { state: PooleanState; game: Game; apply: Apply; captureTime: () => number | null; filmPause: () => void; filmPlay: () => void; film: Film | null }) {
  const [open, setOpen] = useState<Open | null>(null)
  const [listening, setListening] = useState(false)
  const [saving, setSaving] = useState(false) // the countdown is running
  const [note, setNote] = useState("")
  const [text, setText] = useState("")
  const [saved, setSaved] = useState("")
  const [part, setPart] = useState<string | null>(null) // the part of the play whose choices are open
  const [recent, setRecent] = useState(false)
  const [rate, setRate] = useState(1)
  const [listens, setListens] = useState(() => {
    try {
      return localStorage.getItem(LISTEN_KEY) !== "off"
    } catch {
      return true
    }
  })
  const rec = useRef<Recognition | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const canListen = speechEngine() !== null
  const players = [...game.teamA, ...game.teamB].map((id) => ({ id, name: playerName(state, id) }))
  const ctxOf = (o: Open): Ctx => ({ game, players, spot: o.spot, guarding: (shooter) => [...assignmentsAt(game, o.time)].filter(([, on]) => on.includes(shooter)).map(([d]) => d), base: o.play, ...(o.kind === "shot" ? {} : { expect: o.kind }) })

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
    setPart(null)
    setOpen(null)
    setNote("")
    setText("")
    filmPlay()
  }
  const save = (o: Open) => {
    const { play } = o
    if (!play) return
    const { ref } = o
    apply((g) => (ref ? replacePlay(g, ref, play, o.spot, o.time) : savePlay(g, play, o.spot, o.time)))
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
      if (o.held) return
      setSaving(true)
      timer.current = setTimeout(() => save(o), WAIT)
    } else if (listenOn && listens) listen(o)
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
      if (play && play.kind !== "shot") return
      if (!play && text) {
        setOpen(moved)
        return take([text], moved, false)
      }
      show(moved, !open.hand)
      if (!play && listens) listen(moved)
      return
    }
    begin({ kind: "shot", spot, time: captureTime(), play: null })
  }
  const begin = (o: Open) => {
    filmPause()
    setSaved("")
    setNote("")
    setText("")
    setOpen(o)
    if (listens && !o.play) listen(o)
  }
  // Tapping who it was, instead of saying it: the rest is asked one button at a time.
  const tapPlayer = (o: Open, id: string) => {
    hush()
    haptic("tick")
    show({ ...o, hand: true, play: startPlay(o.kind, id, ctxOf(o)) }, false)
  }
  const change = (ref: EventRef) => {
    const was = playOf(game, ref)
    if (!was) return
    hush()
    stopTimer()
    setPart(null)
    begin({ kind: was.play.kind, ...was, hand: true, held: true, ref })
  }
  // A part changed by a tap waits for Save, so several can be changed in a row.
  const setTo = (o: Open, next: Play, stay: boolean) => {
    haptic("tick")
    hush()
    if (!stay) setPart(null)
    show({ ...o, hand: true, held: true, play: next }, false)
  }
  const speed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length]
    setRate(next)
    film?.speed(next)
  }
  const typed = () => {
    if (!text.trim()) return
    hush()
    const o: Open = open ?? { kind: "shot", spot: null, time: captureTime(), play: null }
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
  const parts = open && play ? partsOf(play, ctxOf(open)) : []
  const chosen = parts.find((x) => x.key === part)
  const last = recent && !open ? recentEvents(game, RECENT) : []
  const name = (id: string) => {
    const p = players.find((x) => x.id === id)!
    const first = p.name.split(" ")[0]
    return players.filter((x) => x.name.split(" ")[0] === first).length > 1 ? p.name : first
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <Mic aria-hidden className="size-4 text-accent" /> Say the play
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Hint text="Tap the court where the shot went up, then say the rest: “Zach good, off Ben, Ian heavy, catch and shoot” or “Adam drive, miss, Evan beat, Lukas rebound”. Say open when nobody guarded it, heave for a deep one, and out of bounds when it went out. For anything that is not a shot, tap the button and say “Alex bad pass, Zach steal” or “Ian fouls Ben”. Saying one thing changes only that part of the play on screen. Or say nothing: tap the player, then the answers, and tap any part to change it." />
        {film && (
          <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Film">
            {[-5, -1].map((s) => (
              <Button key={s} type="button" variant="outline" className="h-11 px-0 tabular-nums" aria-label={`Back ${-s} ${s === -1 ? "second" : "seconds"}`} onClick={() => film.skip(s)}>
                {s}s
              </Button>
            ))}
            <Button type="button" className="h-11 px-0" aria-label={film.playing ? "Pause the film" : "Play the film"} onClick={film.toggle}>
              {film.playing ? <Pause aria-hidden /> : <PlayIcon aria-hidden />}
            </Button>
            {[1, 5].map((s) => (
              <Button key={s} type="button" variant="outline" className="h-11 px-0 tabular-nums" aria-label={`Forward ${s} ${s === 1 ? "second" : "seconds"}`} onClick={() => film.skip(s)}>
                +{s}s
              </Button>
            ))}
            <Button type="button" variant="outline" className="h-11 px-0 tabular-nums" aria-label={`Film speed, ${rate}x now`} onClick={speed}>
              {rate}x
            </Button>
          </div>
        )}
        <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
          <HalfCourt plain value={open?.spot ?? null} onChange={tapCourt} />
          <div className="flex min-w-0 flex-col gap-3">
            {!open && (
              <>
                <Button type="button" variant="outline" className="h-12" onClick={() => begin({ kind: "tov", spot: null, time: captureTime(), play: null })}>
                  Turnover or steal
                </Button>
                <Button type="button" variant="outline" className="h-12" onClick={() => begin({ kind: "pf", spot: null, time: captureTime(), play: null })}>
                  Foul
                </Button>
                {canListen && (
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <Switch
                      checked={listens}
                      onCheckedChange={(on) => {
                        setListens(on)
                        try {
                          localStorage.setItem(LISTEN_KEY, on ? "on" : "off")
                        } catch {
                          /* it just will not be remembered */
                        }
                      }}
                      aria-label="Listen when I tap"
                    />
                    Listen when I tap
                  </label>
                )}
              </>
            )}
            {open && (
              <div role="status" className="flex flex-col gap-2 rounded-lg border border-primary p-3">
                <p className="text-xs text-muted-foreground">
                  {open.time !== null ? `At ${formatVideoTime(open.time)}. ` : ""}
                  {listening ? "Listening." : saving ? "Saving." : ""}
                </p>
                {play ? <p className="text-lg leading-snug font-semibold">{playLine(play, ctxOf(open))}</p> : <p className="text-lg font-semibold">{open.kind === "shot" ? (listening ? "Who shot it, and what happened?" : "Who shot it?") : open.kind === "tov" ? "Who lost it?" : "Who fouled?"}</p>}
                {!play &&
                  [game.teamA, game.teamB].map((team, i) => (
                    <div key={i} className="flex flex-wrap gap-2" role="group" aria-label={`Team ${i ? "B" : "A"}`}>
                      {team.map((id) => (
                        <Chip key={id} selected={false} onClick={() => tapPlayer(open, id)}>
                          {name(id)}
                        </Chip>
                      ))}
                    </div>
                  ))}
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
                        <Chip key={x.label} selected={false} onClick={() => (hush(), haptic("tick"), show({ ...open, play: x.play }, !open.hand))}>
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
                      {asks.length ? "Save as it is" : open.ref ? "Save the change" : "Save now"}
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
                      <Mic aria-hidden /> {!play ? "Say it" : asks.length ? "Say it" : "Fix it"}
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
        {open && play && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-muted-foreground">Tap any part to change it</p>
            <div className="flex flex-wrap gap-2">
              {parts.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  aria-expanded={part === x.key}
                  onClick={() => {
                    stopTimer()
                    hush()
                    setOpen({ ...open, hand: true, held: true })
                    setPart(part === x.key ? null : x.key)
                  }}
                  className={`min-h-11 rounded-lg border px-3 py-1 text-left hover:bg-muted ${part === x.key ? "border-primary bg-muted" : "bg-card"}`}
                >
                  <span className="block text-xs text-muted-foreground">{x.label}</span>
                  <span className="block text-sm font-medium">{x.value}</span>
                </button>
              ))}
              {film && (
                <button
                  type="button"
                  onClick={() => {
                    haptic("tick")
                    stopTimer()
                    hush()
                    setOpen({ ...open, hand: true, held: true, time: captureTime() })
                  }}
                  className="min-h-11 rounded-lg border bg-card px-3 py-1 text-left hover:bg-muted"
                >
                  <span className="block text-xs text-muted-foreground">{open.time !== null ? `At ${formatVideoTime(open.time)}` : "No time"}</span>
                  <span className="block text-sm font-medium">Use the film&apos;s time</span>
                </button>
              )}
              {film && open.time !== null && (
                <Button type="button" variant="ghost" className="h-12" onClick={() => (stopTimer(), hush(), setOpen({ ...open, hand: true, held: true }), film.watch(open.time!))}>
                  <PlayIcon aria-hidden /> Watch it
                </Button>
              )}
            </div>
            {chosen && (
              <div role="group" aria-label={chosen.label} className="flex flex-wrap gap-2 rounded-lg border border-primary p-3">
                <p className="w-full text-sm font-medium">{chosen.many ? `${chosen.label}: pick one or more` : chosen.label}</p>
                {chosen.options.map((x) => (
                  <Chip key={x.label} selected={x.on} onClick={() => setTo(open, x.play, !!chosen.many)}>
                    {x.label}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        )}
        {!open && (
          <div className="flex flex-col gap-2">
            <Button type="button" variant="ghost" className="h-11 self-start px-3" aria-expanded={recent} onClick={() => setRecent(!recent)}>
              <Pencil aria-hidden /> {recent ? "Hide the last plays" : "Change one of the last plays"}
            </Button>
            {recent && !last.length && <p className="text-sm text-muted-foreground">No plays logged yet.</p>}
            {last.map((ref) => {
              const p = playOf(game, ref)
              return (
                p && (
                  <button key={ref.id} type="button" onClick={() => change(ref)} className="flex min-h-11 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left text-sm hover:bg-muted">
                    <span className="shrink-0 text-muted-foreground tabular-nums">{p.time !== null ? formatVideoTime(p.time) : "No time"}</span>
                    <span className="min-w-0 flex-1">{playLine(p.play, ctxOf({ kind: p.play.kind, ...p }))}</span>
                  </button>
                )
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
