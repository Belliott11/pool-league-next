import { GameSummaryCard } from "@/components/GameSummaryCard"
import { gameOver, raceLine } from "@/lib/race"
import { LiveGameplan } from "@/components/Gameplan"
import { GuardPlanCard } from "@/components/GuardPlan"
import { PregameFilm } from "@/components/PregameFilm"
import { Announcer } from "@/components/Announcer"
import { ReviewThat } from "@/components/ReviewThat"
import { flagReview, setStream } from "@/lib/scorekeeper"
import { LiveStream } from "@/components/LiveStream"
import { StreamLink } from "@/components/StreamLink"
import { TakeThree } from "./TakeThree"
import type { PlayerControl } from "@/components/YouTubePlayer"
import { myPlayerId, useWho } from "@/lib/identity"
import { FlipDigits } from "@/components/FlipDigits"
import { CalendarDays, Radio, Tv } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { Button } from "@/components/ui/button"
import { haptic } from "@/lib/haptics"
import { findLiveGame, liveTargetOf, liveTotals } from "@/lib/live"
import { playerName } from "@/lib/players"
import { liveScoreOf } from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"
import { TEAM } from "@/lib/teamColors"
import { cn } from "@/lib/utils"
import { Confetti, useScorePops, type Pop } from "./LiveGamePage"
import { LiveOdds } from "./LiveOdds"
import { LivePickem } from "@/pages/games/PickEm"
import { LiveProps } from "@/pages/games/Props"
import { LiveBets, LiveMoreProps } from "@/pages/games/Bets"
import { LiveFantasy } from "@/pages/games/Fantasy"
import { getClient } from "@/lib/cloud"
import { Scorekeeper, ViewerSetup } from "./Scorekeeper"
import { TvBoard } from "./TvBoard"

const NONE: Game = { id: "", date: "", teamA: [], teamB: [], stats: [], scoringEvents: [], turnoverEvents: [], stealEvents: [], foulEvents: [] }

function Side({ side, ids, total, other, game, state, pops }: { side: "A" | "B"; ids: string[]; total: number; other: number; game: Game; state: PooleanState; pops: Pop[] }) {
  const won = !game.liveInProgress && total > other
  return (
    <section className="flex min-w-0 flex-col gap-2" aria-label={`Team ${side}`}>
      <div className={cn("rounded-xl border-2 p-3 text-center transition-colors duration-300", won && "anim-sheen", total > other ? cn(TEAM[side].border, TEAM[side].tint) : "border-border bg-card")}>
        <div className={cn("text-sm font-semibold", TEAM[side].text)}>Team {side}</div>
        <div className="flex justify-center text-6xl leading-none">
          <FlipDigits value={total} />
        </div>
      </div>
      {ids.map((id) => {
        const mine = pops.filter((p) => p.pid === id)
        const pts = liveScoreOf(game, [id])
        return (
          <div key={id} className="relative flex min-h-11 items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2">
            {mine.map((p) => (
              <span key={p.key} aria-hidden className={cn("anim-flash pointer-events-none absolute inset-0 rounded-lg ring-2", p.points === 3 ? "ring-gold" : "ring-primary")} />
            ))}
            {mine.map((p) => (
              <span key={`n${p.key}`} aria-hidden className={cn("anim-pop-float pointer-events-none absolute right-2 top-0 z-10 font-display font-extrabold", p.points === 3 ? "text-3xl text-gold" : "text-2xl text-primary")}>
                +{p.points}
              </span>
            ))}
            <span className="truncate font-medium">{playerName(state, id)}</span>
            <span className="text-2xl">
              <FlipDigits value={pts} />
            </span>
          </div>
        )
      })}
    </section>
  )
}

// The live scoreboard for anyone who is not the editor: the same score, odds and effects, with no buttons.
// It follows whatever the editor is scoring; the data refreshes every few seconds.
export function LiveWatch({ state, onClose, onRecap }: { state: PooleanState; onClose: () => void; onRecap?: (date: string) => void }) {
  const who = useWho() // who flagged a moment, when they have said who they are
  const stream = useRef<PlayerControl | null>(null) // the live stream, so a flagged moment notes where it was
  const live = findLiveGame(state)
  const [tv, setTv] = useState(false)
  // Remember the game so that when it ends the final score stays on screen instead of vanishing.
  const lastId = useRef<string | undefined>(live?.id)
  if (live) lastId.current = live.id
  const game = live ?? state.games.find((g) => g.id === lastId.current)
  const shown = game ?? NONE
  const pops = useScorePops(shown)
  const seen = useRef(pops.length)
  useEffect(() => {
    if (pops.length > seen.current) haptic("tick")
    seen.current = pops.length
  }, [pops.length])

  const [a, b] = liveTotals(shown)
  const target = liveTargetOf(shown)
  const over = gameOver(a, b, target)
  const wasOver = useRef(over)
  useEffect(() => {
    if (shown.id && over && !wasOver.current) haptic("success")
    wasOver.current = over
  }, [over, shown.id])

  if (!game) {
    // With the shared-data cloud, anyone can start a game from here.
    if (getClient()) return <ViewerSetup state={state} onClose={onClose} />
    return (
      <EmptyState
        title="No live game right now"
        hint="When a game is being scored it shows up here and updates by itself."
        action={<Button onClick={onClose}>Back to games</Button>}
      />
    )
  }

  const isLive = !!game.liveInProgress
  const last = [...(game.liveScores ?? []), ...(game.scorekeeperScores ?? [])].at(-1)
  const hint = !isLive
    ? `Final: Team ${a > b ? "A" : b > a ? "B" : "A and B tied"}${a === b ? "" : " won"}, ${a} to ${b}.`
    : raceLine(a, b, target)

  return (
    <div data-no-swipe className="mx-auto flex w-full max-w-md flex-col gap-3">
      {isLive && over && a !== b && <Confetti />}
      <div className="flex items-center justify-between gap-2">
        <span className={cn("flex items-center gap-1.5 text-sm font-semibold", isLive ? "text-primary" : "text-muted-foreground")}>
          <Radio className={cn("size-4", isLive && "animate-pulse")} aria-hidden />
          {isLive ? "Live" : "Final"}
        </span>
        <span className="text-xs text-muted-foreground">{isLive ? "Updates by itself every few seconds" : "This game has ended"}</span>
      </div>
      <p className={cn("rounded-lg px-3 py-2 text-center text-sm font-medium", !isLive && a !== b ? "bg-pos text-white" : "bg-muted")} role="status">
        {hint}
      </p>
      <Announcer state={state} />
      {isLive && game.test && (
        <p className="rounded-lg border border-gold px-3 py-2 text-center text-sm">Test game. It sends no alerts and is thrown away when it ends.</p>
      )}
      {isLive && game.streamUrl && <LiveStream url={game.streamUrl} control={stream} />}
      {isLive ? (
        <Scorekeeper game={game} state={state} pops={pops}>
        <div className="grid grid-cols-2 gap-3">
          <Side side="A" ids={game.teamA} total={a} other={b} game={game} state={state} pops={pops} />
          <Side side="B" ids={game.teamB} total={b} other={a} game={game} state={state} pops={pops} />
        </div>
        </Scorekeeper>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Side side="A" ids={game.teamA} total={a} other={b} game={game} state={state} pops={pops} />
          <Side side="B" ids={game.teamB} total={b} other={a} game={game} state={state} pops={pops} />
        </div>
      )}
      {last && (
        <p className="text-center text-sm text-muted-foreground" aria-live="polite">
          Last score: {playerName(state, last.pid)} +{last.points}
        </p>
      )}
      {!isLive && <GameSummaryCard state={state} game={game} />}
      {isLive && <LivePickem state={state} game={game} />}
      {isLive && <LiveProps state={state} game={game} />}
      {isLive && <LiveMoreProps state={state} game={game} />}
      {isLive && <LiveBets state={state} game={game} />}
      {isLive && <LiveFantasy state={state} game={game} />}
      {isLive && <LiveGameplan state={state} game={game} />}
      {isLive && <GuardPlanCard state={state} game={game} />}
      {isLive && <PregameFilm state={state} game={game} />}
      {isLive && <LiveOdds game={game} />}
      {isLive && <TakeThree state={state} game={game} />}
      {isLive && <StreamLink current={game.streamUrl} onSave={async (url) => (await setStream(game.id, url)).ok} />}
      {isLive && <ReviewThat count={(game.reviews ?? []).length} onFlag={async (at, note) => (await flagReview(game.id, at, note, myPlayerId(who, state.players), game.streamUrl ? stream.current?.time() : null)).ok} />}
      <Button variant="outline" onClick={() => setTv(true)}>
        <Tv aria-hidden /> Big scoreboard for a TV
      </Button>
      {tv && <TvBoard game={game} state={state} onClose={() => setTv(false)} />}
      {!isLive && onRecap && (
        <Button onClick={() => onRecap(game.date)}>
          <CalendarDays aria-hidden /> See tonight&apos;s recap
        </Button>
      )}
      <Button variant="ghost" onClick={onClose}>
        Back to games
      </Button>
    </div>
  )
}
