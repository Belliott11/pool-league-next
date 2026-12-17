import { useCallback, useEffect, useMemo, useState } from "react"
import { Coins, Target } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getClient } from "@/lib/cloud"
import { myPlayerId, useWho } from "@/lib/identity"
import { liveOpenForVotes } from "@/lib/pickem"
import { playerName } from "@/lib/players"
import type { PropPick } from "@/lib/props"
import { loadProps } from "@/lib/propsCloud"
import { basketCount, bettingBoard, liveChances, livePrice, STAKE, threeLines, type Bet } from "@/lib/bets"
import { castBet, loadBets } from "@/lib/betsCloud"
import { settleFuture } from "@/lib/futures"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"

type Game = PooleanState["games"][number]
const pct = (v: number) => `${Math.round(v * 100)}%`
const signedPts = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`

function useBets(gameId?: string, every = 0) {
  const client = getClient()
  const [bets, setBets] = useState<Bet[]>([])
  const refresh = useCallback(() => {
    if (client) void loadBets(client, gameId).then(setBets)
  }, [client, gameId])
  useEffect(() => {
    refresh()
    if (!every) return
    const t = setInterval(refresh, every)
    return () => clearInterval(t)
  }, [refresh, every])
  return { client, bets, setBets, refresh }
}

// Before the first basket, under the points lines: each player's 3s line and who scores the first basket.
export function LiveMoreProps({ state, game }: { state: PooleanState; game: Game }) {
  const who = useWho()
  const me = myPlayerId(who, state.players)
  const open = liveOpenForVotes(game)
  const { client, bets, setBets, refresh } = useBets(game.id, open ? 10000 : 0)
  const lines = useMemo(() => threeLines(state, game), [state, game])
  const [refused, setRefused] = useState("")
  if (!client || !open) return null
  const players = [...game.teamA, ...game.teamB]
  const mine = (kind: Bet["kind"], key: string) => bets.find((b) => b.kind === kind && b.key === key && b.voter === me)?.pick
  const place = async (bet: Omit<Bet, "gameId" | "voter">) => {
    if (!me) return
    const full: Bet = { ...bet, gameId: game.id, voter: me }
    setBets((cur) => [...cur.filter((b) => !(b.kind === bet.kind && b.key === bet.key && b.voter === me)), full])
    const ok = await castBet(client, full)
    setRefused(ok ? "" : `${bet.kind}|${bet.key}`)
    refresh()
  }
  const firstPays = STAKE * (players.length - 1)
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-3" aria-label="More props">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Target aria-hidden className="size-4 text-accent" /> More props: 3s and the first basket. Closes at the first basket.
      </h3>
      {!me && <p className="text-xs text-muted-foreground">Pick who you are at the top of the page to bet.</p>}
      <div className="flex flex-col gap-1.5">
        <h4 className="text-sm font-semibold">Who scores first? <span className="font-normal text-muted-foreground">Right pays +{firstPays}, wrong costs −{STAKE}.</span></h4>
        <div className="flex flex-wrap gap-1.5">
          {players.map((pid) => {
            const on = mine("first", "first") === pid
            const n = bets.filter((b) => b.kind === "first" && b.pick === pid).length
            return (
              <Button key={pid} size="sm" variant="outline" disabled={!me} aria-pressed={on} className={cn(on && "border-primary bg-primary text-primary-foreground")} onClick={() => void place({ kind: "first", key: "first", pick: pid })}>
                {playerName(state, pid)} {n ? `(${n})` : ""}
              </Button>
            )
          })}
        </div>
        {refused === "first|first" && <p role="alert" className="text-xs text-destructive">That bet did not save: it was made on another phone, or the game has started.</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <h4 className="text-sm font-semibold">3s made: over or under? <span className="font-normal text-muted-foreground">Right +{STAKE}, wrong −{STAKE}.</span></h4>
        <ul className="flex flex-col gap-1.5">
          {players.map((pid) => {
            const pick = mine("threes", pid)
            const self = pid === me
            const n = (s: string) => bets.filter((b) => b.kind === "threes" && b.key === pid && b.pick === s).length
            return (
              <li key={pid} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-medium">{playerName(state, pid)}</span> <span className="tabular-nums text-muted-foreground">{lines.get(pid)} 3s</span>
                </span>
                {self ? (
                  <span className="text-xs text-muted-foreground">Your own line</span>
                ) : (
                  (["over", "under"] as const).map((s) => (
                    <Button key={s} size="sm" variant="outline" disabled={!me} aria-pressed={pick === s} aria-label={`${s === "over" ? "Over" : "Under"} ${lines.get(pid)} 3s for ${playerName(state, pid)}`} className={cn("min-w-20 tabular-nums", pick === s && "border-primary bg-primary text-primary-foreground")} onClick={() => void place({ kind: "threes", key: pid, pick: s })}>
                      {s === "over" ? "Over" : "Under"} {n(s) ? `(${n(s)})` : ""}
                    </Button>
                  ))
                )}
                {refused === `threes|${pid}` && <p role="alert" className="w-full text-xs text-destructive">That bet did not save: it was made on another phone, or the game has started.</p>}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

// While a game is live: who wins from here, at the live odds right now. A new bet can go in after every basket.
export function LiveBets({ state, game }: { state: PooleanState; game: Game }) {
  const who = useWho()
  const me = myPlayerId(who, state.players)
  const live = !!game.liveInProgress && !game.test
  const { client, bets, setBets, refresh } = useBets(game.id, live ? 5000 : 0)
  const [refused, setRefused] = useState(false)
  const n = basketCount(game)
  const chances = useMemo(() => liveChances(game), [game])
  if (!client || !live || game.teamA.length === 0 || game.teamB.length === 0) return null
  const pA = chances[n] ?? chances[chances.length - 1]
  const decided = pA <= 0 || pA >= 1
  const mineNow = bets.find((b) => b.kind === "live" && b.key === String(n) && b.voter === me)?.pick
  const myEarlier = bets.filter((b) => b.kind === "live" && b.voter === me && b.key !== String(n)).sort((a, b) => Number(a.key) - Number(b.key))
  const place = async (side: "A" | "B") => {
    if (!me) return
    const bet: Bet = { gameId: game.id, kind: "live", key: String(n), voter: me, pick: side }
    setBets((cur) => [...cur.filter((b) => !(b.kind === "live" && b.key === bet.key && b.voter === me)), bet])
    const ok = await castBet(client, bet)
    setRefused(!ok)
    refresh()
  }
  const team = (side: "A" | "B") => (side === "A" ? game.teamA : game.teamB).map((p) => playerName(state, p)).join(", ")
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-3" aria-label="Live bets">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Coins aria-hidden className="size-4 text-accent" /> Live bet: who wins from here?
      </h3>
      <p className="text-xs text-muted-foreground">At the live odds right now. A long shot pays more, a favourite costs more if it loses. One bet a basket; you can change it until the next basket.</p>
      {!me && <p className="text-xs text-muted-foreground">Pick who you are at the top of the page to bet.</p>}
      {decided ? (
        <p className="text-sm text-muted-foreground">The game is decided, so betting is closed.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {(["A", "B"] as const).map((side) => {
            const price = livePrice(game, Math.min(n, chances.length - 1), side)!
            const on = mineNow === side
            return (
              <Button key={side} variant="outline" disabled={!me} aria-pressed={on} onClick={() => void place(side)}
                className={cn("h-auto flex-col items-start gap-0.5 whitespace-normal py-2 text-left", on && "border-primary bg-primary text-primary-foreground")}>
                <span className="font-semibold">{side === "A" ? "Team A" : "Team B"}, {pct(price.q)}</span>
                <span className={cn("text-xs", on ? "text-primary-foreground/90" : "text-muted-foreground")}>{team(side)}</span>
                <span className={cn("text-xs tabular-nums", on ? "text-primary-foreground" : "")}>Right +{price.win}, wrong −{price.lose}</span>
              </Button>
            )
          })}
        </div>
      )}
      {refused && <p role="alert" className="text-xs text-destructive">That bet did not save: a basket went in first, or it was made on another phone. Try again at the new score.</p>}
      {myEarlier.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Your bets this game: {myEarlier.map((b) => { const pr = livePrice(game, Number(b.key), b.pick as "A" | "B"); return `Team ${b.pick} at ${pr ? pct(pr.q) : "?"}` }).join(", ")}.
        </p>
      )}
    </section>
  )
}

// The betting board on the Games home: everyone's points over every settled points line, 3s line, first basket and live bet.
export function BettingBoard({ state }: { state: PooleanState }) {
  const client = getClient()
  const [props, setProps] = useState<PropPick[]>([])
  const { bets } = useBets()
  useEffect(() => {
    if (client) void loadProps(client).then(setProps)
  }, [client, state])
  const rows = useMemo(() => {
    const futures = bets.flatMap((b) => (b.kind === "future" ? [settleFuture(state, b)].filter((x) => x !== null) : []))
    return bettingBoard(state, props, bets, {}, futures)
  }, [state, props, bets])
  if (!rows.length) return null
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-sm font-semibold">Betting board</h4>
      <p className="text-xs text-muted-foreground">Points lines, 3s lines, first baskets and live bets on finished games, and season futures once their season closes. Lines are ±{STAKE}; live bets and futures pay by their odds.</p>
      <ol className="flex flex-col gap-1 text-sm" aria-label="Betting board">
        {rows.slice(0, 10).map((r, i) => (
          <li key={r.voter} className="flex items-baseline justify-between gap-2">
            <span className={cn("min-w-0", r.bets < 5 && "italic")}>
              {i + 1}. <span className="font-medium">{playerName(state, r.voter)}</span>
              <span className="block text-xs text-muted-foreground">
                {r.right} of {r.bets} right{r.best ? `, best: ${r.best.label.toLowerCase()} ${signedPts(r.best.points)}` : ""}
              </span>
            </span>
            <span className={cn("shrink-0 font-semibold tabular-nums", r.points > 0 ? "text-pos" : r.points < 0 ? "text-neg" : "")}>{signedPts(r.points)}</span>
          </li>
        ))}
      </ol>
      {rows.some((r) => r.bets < 5) && <p className="text-xs text-muted-foreground">In italics: under 5 bets so far.</p>}
    </div>
  )
}
