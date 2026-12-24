import { useCallback, useEffect, useState } from "react"
import { TrendingUp } from "lucide-react"
import { Hint } from "@/components/Hint"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { type Bet } from "@/lib/bets"
import { castBet, loadBets } from "@/lib/betsCloud"
import { getClient } from "@/lib/cloud"
import { pulse } from "@/lib/feel"
import { FUTURE_MARKETS, futureChance, futureKey, futureOdds, futurePoints, MARKET_TEXT, openSet, type FutureMarket } from "@/lib/futures"
import { myPlayerId, useWho } from "@/lib/identity"
import { seasonDue } from "@/lib/newSeason"
import { isOffseason } from "@/lib/offseason"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PreviewNote } from "@/components/PreviewNote"
import { usePreview } from "@/lib/preview"

const SHOW = 6
const pct = (v: number) => (v > 0 && v < 0.01 ? "under 1%" : `${Math.round(v * 100)}%`)
const minute = () => new Date(Math.floor(Date.now() / 60000) * 60000).toISOString()

// Season futures (futures.ts): bet on who finishes first in the MVP, Best player and Defender races, and which season team takes the
// title, at today's odds. One pick per market per phone, changeable (a change is priced again). Paid when the season or set closes.
export function SeasonFuturesCard({ state }: { state: PooleanState }) {
  const client = getClient()
  const who = useWho()
  const me = myPlayerId(who, state.players)
  const [bets, setBets] = useState<Bet[]>([])
  const [market, setMarket] = useState<FutureMarket>("mvp")
  const [refused, setRefused] = useState(false)
  const now = minute()
  const refresh = useCallback(() => {
    if (client) void loadBets(client).then((b) => setBets(b.filter((x) => x.kind === "future")))
  }, [client])
  useEffect(refresh, [refresh])
  const set = openSet(state)
  const markets = FUTURE_MARKETS.filter((m) => m !== "title" || (set && !set.drafting))
  const gameId = futureKey(state, market)
  // The odds take a few thousand simulated seasons, so they are worked out after the page paints, not in its way.
  const [odds, setOdds] = useState<Map<string, number> | null | undefined>(undefined)
  useEffect(() => {
    setOdds(undefined)
    const t = setTimeout(() => setOdds(gameId ? futureOdds(state, gameId, market, now) : null), 0)
    return () => clearTimeout(t)
  }, [state, gameId, market, now])
  const live = state.games.some((g) => g.liveInProgress && !g.test)
  // Between seasons the last summer is not closed yet but long over, so there is nothing to bet on until the next one starts.
  const started = state.games.some((g) => !g.test && !g.liveInProgress && g.date >= (state.currentSeasonStartedAt ?? ""))
  const preview = usePreview() // the editor's preview of hidden features (preview.ts): shown off-season, bets kept on this phone
  if (!client || !markets.length || (!preview && (!started || isOffseason(state) || seasonDue(state)))) return null
  const name = (id: string) => (market === "title" ? (set?.teams.find((t) => t.id === id)?.name ?? id) : playerName(state, id))
  const mine = bets.find((b) => b.gameId === gameId && b.key === market && b.voter === me)
  const lines = odds ? [...odds].sort((a, b) => b[1] - a[1]) : []
  const shown = lines.slice(0, SHOW)
  if (mine && !shown.some(([id]) => id === mine.pick)) {
    const at = lines.find(([id]) => id === mine.pick)
    if (at) shown.push(at)
  }
  const place = async (id: string, el: HTMLElement) => {
    if (!me || !gameId) return
    const bet: Bet = { gameId, kind: "future", key: market, voter: me, pick: id, at: new Date().toISOString() }
    setBets((cur) => [...cur.filter((b) => !(b.gameId === gameId && b.key === market && b.voter === me)), bet])
    const ok = await castBet(client, bet)
    setRefused(!ok)
    if (ok) pulse(el)
    refresh()
  }
  const myOpen = bets.filter((b) => b.voter === me && (b.gameId === futureKey(state, b.key as FutureMarket)))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display">
          <TrendingUp aria-hidden className="size-4 text-accent" /> Season futures
        </CardTitle>
        <Hint text="Bet on who finishes first, at today's odds. A long shot pays the most: right pays 100 times the chance against your pick, wrong costs 100 times its chance, so a fair bet breaks even. One pick per race; changing it prices it again. Paid on the betting board when the season (or the season teams) closes." />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {preview && <PreviewNote what={!started || isOffseason(state) ? "Season futures open for everyone once the season's first game is in." : undefined} />}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which race">
          {markets.map((m) => (
            <Button key={m} size="sm" variant="outline" aria-pressed={m === market} onClick={() => setMarket(m)} className={cn(m === market && "border-foreground font-semibold")}>
              {MARKET_TEXT[m]}
            </Button>
          ))}
        </div>
        {!me && <p className="text-xs text-muted-foreground">Pick who you are at the top of the page to bet.</p>}
        {live && <p className="text-xs text-muted-foreground">Closed while a game is live; it opens again at the final.</p>}
        {odds === undefined ? (
          <p className="text-muted-foreground" aria-live="polite">Working out the odds…</p>
        ) : !odds ? (
          <p className="text-muted-foreground">{market === "title" ? "No odds for this one yet: it opens after the first night." : "No odds for this one yet: it opens once a game from this season has its stats entered."}</p>
        ) : (
          <ul className="flex flex-col gap-1.5" aria-label={`${MARKET_TEXT[market]} futures`}>
            {shown.map(([id, p]) => {
              const on = mine?.pick === id
              const takers = bets.filter((b) => b.gameId === gameId && b.key === market && b.pick === id).length
              const sure = p >= 0.995
              return (
                <li key={id}>
                  <Button variant="outline" disabled={!me || live || sure} aria-pressed={on} onClick={(e) => void place(id, e.currentTarget)}
                    className={cn("h-auto w-full justify-between gap-2 whitespace-normal py-2 text-left", on && "border-primary bg-primary text-primary-foreground")}>
                    <span className="min-w-0">
                      <span className="font-medium">{name(id)}</span>
                      {takers > 0 && <span className={cn("ml-1 text-xs", on ? "text-primary-foreground/90" : "text-muted-foreground")}>({takers})</span>}
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums">
                      <span className="block font-semibold">{pct(p)}</span>
                      {sure ? "settled" : `+${futurePoints(p, 1)} / −${-futurePoints(p, 0)}`}
                    </span>
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        {refused && <p role="alert" className="text-xs text-destructive">That bet did not save: a game went live, or it was made on another phone.</p>}
        {myOpen.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Your futures:{" "}
            {myOpen
              .map((b) => {
                const c = futureChance(state, b)
                const n = b.key === "title" ? (set?.teams.find((t) => t.id === b.pick)?.name ?? b.pick) : playerName(state, b.pick)
                return `${n} for ${MARKET_TEXT[b.key as FutureMarket]}${c === null ? "" : ` at ${pct(c)}`}`
              })
              .join(", ")}
            .
          </p>
        )}
      </CardContent>
    </Card>
  )
}
