import { useMemo, useState } from "react"
import { ArrowLeft, Dices, Share2 } from "lucide-react"
import { Hint } from "@/components/Hint"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BoxScore } from "@/pages/games/DreamMatchupPage"
import { allVersions, eraKey, parseEraKey, START, thenNow, type Version, type When } from "@/lib/thenNow"
import { formatDateDisplay, joinNames, signed } from "@/lib/format"
import { playerName } from "@/lib/players"
import { shareText } from "@/lib/shareText"
import { SITE } from "@/lib/site"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"

// Then against now at #/games/then/<ben~now>.<ben~start> (src/lib/thenNow.ts): a dream matchup across time, each player at their start,
// their peak or now, by the form rating. Changing a team changes the address, so a matchup can be sent as a link.

const pct = (p: number) => `${Math.round(p * 100)}%`
const WHEN: Record<When, string> = { now: "Now", peak: "Peak", start: "Start" }

export function ThenNowPage({ state, matchup, onBack, onPick, onOpenPlayer }: { state: PooleanState; matchup: string; onBack: () => void; onPick: (key: string) => void; onOpenPlayer: (id: string) => void }) {
  const versions = useMemo(() => allVersions(state), [state])
  const byPlayer = useMemo(() => {
    const m = new Map<string, Version[]>()
    for (const v of versions.values()) m.set(v.id, [...(m.get(v.id) ?? []), v])
    return [...m].sort((x, y) => playerName(state, x[0]).localeCompare(playerName(state, y[0])))
  }, [versions, state])
  // No matchup in the address: the player who has moved most since their start, against their start.
  const [start] = useState<[string[], string[]]>(() => {
    if (matchup) return parseEraKey(matchup, new Set(versions.keys()))
    const moved = [...versions.values()].filter((v) => v.when === "start").sort((x, y) => Math.abs(versions.get(`${y.id}~now`)!.mean - y.mean) - Math.abs(versions.get(`${x.id}~now`)!.mean - x.mean))[0]
    return moved ? [[`${moved.id}~now`], [moved.key]] : [[], []]
  })
  const [a, setA] = useState(start[0])
  const [b, setB] = useState(start[1])
  const [again, setAgain] = useState(0)
  const [sent, setSent] = useState("")
  const t = useMemo(() => thenNow(state, a, b, again), [state, a, b, again])
  const label = (key: string) => {
    const v = versions.get(key)
    return v ? `${playerName(state, v.id)} (${WHEN[v.when].toLowerCase()})` : key
  }
  const set = (key: string, side: "A" | "B" | null) => {
    const na = side === "A" ? [...a.filter((x) => x !== key), key] : a.filter((x) => x !== key)
    const nb = side === "B" ? [...b.filter((x) => x !== key), key] : b.filter((x) => x !== key)
    setA(na)
    setB(nb)
    setAgain(0)
    if (na.length && nb.length) onPick(eraKey(na, nb))
  }
  const fav = t ? (t.chance >= 0.5 ? a : b) : []
  const top = t ? [...t.game.lines].sort((x, y) => y.points - x.points)[0] : null
  const share = async () => {
    if (!t) return
    const lines = [
      `Then against now: ${joinNames(a.map(label))} against ${joinNames(b.map(label))}`,
      `${joinNames(fav.map(label))} ${fav.length === 1 ? "wins" : "win"} ${pct(Math.max(t.chance, 1 - t.chance))} of the time.`,
      `One run: ${t.game.a} to ${t.game.b}${top ? `, ${label(top.id)} with ${top.points}` : ""}.`,
      `${SITE}#/games/then/${eraKey(a, b)}`,
    ]
    setSent(await shareText(lines.join("\n")))
    setTimeout(() => setSent(""), 2000)
  }
  const uneven = a.length > 0 && b.length > 0 && a.length !== b.length

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Back">
          <ArrowLeft />
        </Button>
        <h2 className="font-display text-2xl font-bold">Then against now</h2>
      </div>
      <p className="text-sm text-muted-foreground">Anyone at their start, their peak or now, on either team. A player can face an earlier version of themselves.</p>

      {byPlayer.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody has three filmed games yet, so there is no then to play against.</p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Teams</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {byPlayer.map(([id, vs]) => (
              <div key={id} className="flex flex-col gap-1 py-2">
                <button type="button" className="flex items-center gap-2 self-start text-sm font-medium hover:underline" onClick={() => onOpenPlayer(id)}>
                  <PlayerAvatar id={id} name={playerName(state, id)} size="sm" /> {playerName(state, id)}
                </button>
                {vs.map((v) => {
                  const side = a.includes(v.key) ? "A" : b.includes(v.key) ? "B" : null
                  return (
                    <div key={v.key} className="flex items-center gap-2 pl-10">
                      <span className={cn("min-w-0 flex-1 text-sm", side && "font-semibold")}>
                        {WHEN[v.when]} <span className="font-normal text-muted-foreground">{signed(v.mean)} a game, after {v.games} games ({formatDateDisplay(v.date)})</span>
                      </span>
                      <div className="flex rounded-md border p-0.5 text-sm" role="group" aria-label={`${playerName(state, id)} ${WHEN[v.when].toLowerCase()}: team`}>
                        {(["A", "B"] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={side === s}
                            onClick={() => set(v.key, side === s ? null : s)}
                            className={cn("min-h-9 min-w-11 rounded px-3 font-medium", side === s ? (s === "A" ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground") : "text-muted-foreground")}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
            <Hint className="pt-2 text-xs" text={<>
              From the form rating: Points added a game, followed game by game. Start is after their first {START} filmed games, peak the best
              after that, now after their latest. Numbers are against an average player.
            </>} />
          </CardContent>
        </Card>
      )}

      {byPlayer.length > 0 && (!a.length || !b.length ? (
        <p className="text-sm text-muted-foreground">Put at least one version on each team.</p>
      ) : uneven ? (
        <p className="text-sm text-muted-foreground">Make the teams the same size: the form rating is against an average player, so it cannot say what an extra player is worth.</p>
      ) : t && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Who wins</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex items-baseline justify-between gap-2 font-display text-lg font-bold tabular-nums">
                <span>Team A {pct(t.chance)}</span>
                <span>Team B {pct(1 - t.chance)}</span>
              </div>
              <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span className="bg-primary" style={{ width: pct(t.chance) }} />
                <span className="bg-foreground/35" style={{ width: pct(1 - t.chance) }} />
              </div>
              <p>
                {Math.abs(t.chance - 0.5) < 0.04 ? "A coin flip." : `${joinNames(fav.map(label))} ${fav.length === 1 ? "wins" : "win"} ${pct(Math.max(t.chance, 1 - t.chance))} of the time.`}{" "}
                Team A adds {signed(t.gap)} a game over Team B by form.
                {t.range[1] - t.range[0] >= 0.02 && ` Team A's chance is likely between ${pct(t.range[0])} and ${pct(t.range[1])}.`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>One game, played out</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p className="font-display text-2xl font-bold tabular-nums">Team A {t.game.a}, Team B {t.game.b}</p>
              <p className="text-muted-foreground">
                {t.game.leadChanges === 0 ? "Wire to wire." : `${t.game.leadChanges} lead ${t.game.leadChanges === 1 ? "change" : "changes"}.`}
                {top ? ` ${label(top.id)} led everyone with ${top.points}.` : ""}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <BoxScore state={state} game={t.game} ids={a} label="Team A" nameOf={label} />
                <BoxScore state={state} game={t.game} ids={b} label="Team B" nameOf={label} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setAgain((n) => n + 1)}>
                  <Dices aria-hidden /> Play it again
                </Button>
                <Button variant="outline" onClick={() => void share()}>
                  <Share2 aria-hidden /> {sent === "copied" ? "Copied" : sent === "failed" ? "Could not share" : "Share this matchup"}
                </Button>
              </div>
              <Hint className="text-xs" text={<>
                The chance is the gap in form between the teams, as a race to {t.target}. One random game at that chance, played like the dream
                matchup's, with each version's shots, passes and misses from their games up to that version's date.
              </>} />
            </CardContent>
          </Card>
        </>
      ))}
    </div>
  )
}
