import { SITE } from "@/lib/site"
import { Play } from "lucide-react"
import { FlipDigits } from "@/components/FlipDigits"
import { TEAM } from "@/lib/teamColors"
import { EmptyState } from "@/components/EmptyState"
import { useEffect, useMemo, useState } from "react"
import { useReadOnly } from "@/lib/mode"
import { LiveOddsMini } from "@/pages/live/LiveOdds"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { PlayerChips, toggleId } from "@/components/PlayerChips"
import {
  EMPTY_FILTERS,
  gameMatchesFilters,
  STAT_FIELD_LABELS,
  type GameFilters,
  type StatField,
} from "@/lib/gameFilters"
import { formatDateDisplay } from "@/lib/format"
import { playerName } from "@/lib/players"
import type { Update } from "@/lib/store"
import {
  gameDefenseStats,
  getGameStats,
  isBalancedGame,
  isCurrentSeasonGame,
  isLiveScoreOnly,
  liveScoreOf,
  shootingStats,
  teamScore,
  twoWayScore,
} from "@/lib/stats"
import type { Game, PooleanState } from "@/lib/types"

export const nativeSelect =
  "h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"

function names(state: PooleanState, ids: string[], fallback: string) {
  return ids.map((id) => playerName(state, id)).join(", ") || fallback
}

function signed(n: number) {
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}`
}

// Best/worst performer of the game by Two-Way score, same as app.js's star/cold badges: only for
// a game with real shots and at least two players.
function bestAndWorst(state: PooleanState, game: Game) {
  const roster = [...game.teamA, ...game.teamB]
  if (game.scoringEvents.length === 0 || roster.length < 2) return null
  const perf = roster
    .filter((id) => state.players.some((p) => p.id === id))
    .map((id) => ({
      id,
      twoWay: twoWayScore(getGameStats(game, id), shootingStats(game, id), gameDefenseStats(game, id)),
    }))
  if (perf.length < 2) return null
  const best = perf.reduce((a, b) => (b.twoWay > a.twoWay ? b : a))
  const worst = perf.reduce((a, b) => (b.twoWay < a.twoWay ? b : a))
  return { best, worst: worst.id === best.id ? null : worst }
}

async function shareGame(state: PooleanState, game: Game) {
  const text = `${formatDateDisplay(game.date)}: ${names(state, game.teamA, "Team A")} ${teamScore(game, game.teamA)} - ${teamScore(game, game.teamB)} ${names(state, game.teamB, "Team B")}`
  const url = `${SITE}#game=${encodeURIComponent(game.id)}`
  if (navigator.share) {
    try {
      await navigator.share({ title: "Poolean Intel", text, url })
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") await navigator.clipboard?.writeText(`${text}\n${url}`)
    }
  } else {
    await navigator.clipboard?.writeText(`${text}\n${url}`)
  }
}

function GameCard({
  state,
  game,
  onOpen,
  onDelete,
}: {
  state: PooleanState
  game: Game
  onOpen: () => void
  onDelete?: () => void
}) {
  const liveOnly = isLiveScoreOnly(game)
  const scoreA = liveOnly ? liveScoreOf(game, game.teamA) : teamScore(game, game.teamA)
  const scoreB = liveOnly ? liveScoreOf(game, game.teamB) : teamScore(game, game.teamB)
  const needsReview = game.scoringEvents.length === 0
  const hasVideo = !!(game.videoUrl || game.masterVideoId)
  const perf = bestAndWorst(state, game)
  const [shared, setShared] = useState(false)

  return (
    <Card data-grow className="cursor-pointer transition-transform active:scale-[0.99]" onClick={onOpen}>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-col gap-0.5">
            {[
              { team: game.teamA, score: scoreA, fb: "Team A", won: scoreA > scoreB, c: TEAM.A },
              { team: game.teamB, score: scoreB, fb: "Team B", won: scoreB > scoreA, c: TEAM.B },
            ].map((t, i) => (
              <span key={i} className="flex items-baseline gap-3">
                <span className={`flex w-12 justify-end text-3xl ${t.c.text} ${t.won ? "" : "opacity-60"}`}>
                  <FlipDigits value={t.score} />
                </span>
                <span className={`text-sm ${t.won ? "font-bold" : "text-muted-foreground"}`}>{names(state, t.team, t.fb)}</span>
              </span>
            ))}
          </div>
          {game.liveInProgress && <LiveOddsMini game={game} />}
          {scoreA + scoreB > 0 && (
            <div
              role="img"
              aria-label={`Score split ${scoreA} to ${scoreB}`}
              className="flex h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted"
            >
              <span className={`${TEAM.A.bg} ${scoreA > scoreB ? "" : "opacity-50"}`} style={{ width: `${(scoreA / (scoreA + scoreB)) * 100}%` }} />
              <span className={`${TEAM.B.bg} ${scoreB > scoreA ? "" : "opacity-50"}`} style={{ width: `${(scoreB / (scoreA + scoreB)) * 100}%` }} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <span>
              {formatDateDisplay(game.date)} &middot; {game.teamA.length + game.teamB.length} players
              {game.notes ? ` · ${game.notes}` : ""}
            </span>
            {hasVideo && (
              <Badge variant="secondary" title="This game has a recording. Open the game to watch it.">
                <Play aria-hidden className="size-3" /> Video
              </Badge>
            )}
            {hasVideo && needsReview && <Badge variant="secondary">Needs Review</Badge>}
            {game.liveInProgress && <Badge variant="secondary">Live now</Badge>}
            {!game.liveInProgress && liveOnly && <Badge variant="secondary">Live score only</Badge>}
            {!isBalancedGame(game) && (
              <Badge variant="secondary" title="Excluded from Stats page rates unless Include Imbalanced Games is on.">
                {game.teamA.length}v{game.teamB.length}
              </Badge>
            )}
            {!isCurrentSeasonGame(state, game) && <Badge variant="secondary">Past Season</Badge>}
            {game.stoppedEarly && (
              <Badge variant="secondary" title="This game ended early, so it is not comparable to a complete game.">
                Stopped Early
              </Badge>
            )}
            {perf && (
              <Badge className="bg-pos/10 text-pos" title="Best individual performance this game by Two-Way score.">
                {playerName(state, perf.best.id)} {signed(perf.best.twoWay)}
              </Badge>
            )}
            {perf?.worst && (
              <Badge variant="secondary" title="Lowest Two-Way score of the game. Every game has one, and it is usually a close call.">
                {playerName(state, perf.worst.id)} {signed(perf.worst.twoWay)}
              </Badge>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-2" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await shareGame(state, game)
              setShared(true)
              setTimeout(() => setShared(false), 1500)
            }}
          >
            {shared ? "Shared" : "Share"}
          </Button>
          {onDelete && (
            <Button size="sm" variant="ghost" className="ml-auto text-destructive hover:bg-destructive/10" onClick={onDelete}>
              Delete
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function AdvancedFilters({
  state,
  filters,
  setFilters,
}: {
  state: PooleanState
  filters: GameFilters
  setFilters: (f: GameFilters) => void
}) {
  const players = [...state.players].sort((a, b) => a.name.localeCompare(b.name))
  const setStat = (patch: Partial<GameFilters["stat"]>) =>
    setFilters({ ...filters, stat: { ...filters.stat, ...patch } })
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <PlayerChips
          state={state}
          selected={filters.playerIds}
          onToggle={(id) => setFilters({ ...filters, playerIds: toggleId(filters.playerIds, id) })}
        />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select
            className={nativeSelect}
            value={filters.teamMode}
            onChange={(e) => setFilters({ ...filters, teamMode: e.target.value as GameFilters["teamMode"] })}
          >
            <option value="either">On either team</option>
            <option value="together">On the same team</option>
            <option value="against">Against each other</option>
          </select>
          <label className="flex items-center gap-1">
            From
            <Input type="date" className="w-40" value={filters.dateFrom} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })} />
          </label>
          <label className="flex items-center gap-1">
            To
            <Input type="date" className="w-40" value={filters.dateTo} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select className={nativeSelect} value={filters.stat.playerId} onChange={(e) => setStat({ playerId: e.target.value })}>
            <option value="">Any player&hellip;</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className={nativeSelect} value={filters.stat.field} onChange={(e) => setStat({ field: e.target.value as StatField })}>
            {(Object.keys(STAT_FIELD_LABELS) as StatField[]).map((f) => (
              <option key={f} value={f}>
                {STAT_FIELD_LABELS[f]}
              </option>
            ))}
          </select>
          <select className={nativeSelect} value={filters.stat.op} onChange={(e) => setStat({ op: e.target.value as GameFilters["stat"]["op"] })}>
            <option value="gt">more than</option>
            <option value="gte">at least</option>
            <option value="lt">fewer than</option>
            <option value="lte">at most</option>
            <option value="eq">exactly</option>
          </select>
          <Input type="number" className="w-24" placeholder="value" value={filters.stat.value} onChange={(e) => setStat({ value: e.target.value })} />
        </div>
      </CardContent>
    </Card>
  )
}

const FIRST_GAMES = 5

export function GameLog({
  state,
  update,
  onOpen,
}: {
  state: PooleanState
  update: Update
  onOpen: (game: Game) => void
}) {
  // A deleted game can be put back for a few seconds, in the same spot in the list.
  const [undo, setUndo] = useState<{ game: Game; index: number } | null>(null)
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 10_000)
    return () => clearTimeout(t)
  }, [undo])
  const readOnly = useReadOnly()
  const [filters, setFilters] = useState<GameFilters>(EMPTY_FILTERS)
  const [showAdvanced, setShowAdvanced] = useState(false)
  // The newest few games show first so the rest of the page is within reach; a search always shows every match.
  const [showAll, setShowAll] = useState(false)

  const games = useMemo(
    () =>
      [...state.games]
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .filter((g) => gameMatchesFilters(state, g, filters)),
    [state, filters],
  )

  // Clear and the count show only once a filter is on; the score chips live with the other filters.
  const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="min-w-48 flex-1"
          placeholder="Search players, dates, notes, or try 10+ points"
          value={filters.text}
          onChange={(e) => setFilters({ ...filters, text: e.target.value })}
        />
        <Button variant="outline" size="sm" aria-expanded={showAdvanced} onClick={() => setShowAdvanced((v) => !v)}>
          Filters
        </Button>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
            Clear
          </Button>
        )}
      </div>
      {(showAdvanced || filtered) && (
      <div className="flex flex-wrap items-center gap-2" aria-label="Quick filters">
        {[8, 10, 12].map((n) => {
          const on = filters.stat.playerId === "" && filters.stat.field === "pts" && filters.stat.op === "gte" && filters.stat.value === String(n)
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => setFilters({ ...filters, stat: on ? EMPTY_FILTERS.stat : { playerId: "", field: "pts", op: "gte", value: String(n) } })}
              className={`min-h-8 rounded-md border px-3 text-xs font-medium ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground"}`}
            >
              Someone scored {n}+
            </button>
          )
        })}
        {filtered && (
          <span className="text-xs text-muted-foreground">
            {games.length} of {state.games.length} games
          </span>
        )}
      </div>
      )}
      {undo && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2 text-sm">
          <span>Game deleted.</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const { game, index } = undo
              update((s) => (s.games.some((x) => x.id === game.id) ? s : { ...s, games: [...s.games.slice(0, index), game, ...s.games.slice(index)] }))
              setUndo(null)
            }}
          >
            Undo
          </Button>
        </div>
      )}
      {showAdvanced && <AdvancedFilters state={state} filters={filters} setFilters={setFilters} />}
      {state.games.length === 0 ? (
        <EmptyState title="No games yet" hint="Create a game below, then log its shots to start the record." />
      ) : games.length === 0 ? (
        <EmptyState title="No games match those filters" hint="Loosen or clear the filters to see more games." />
      ) : (
        (showAll || JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS) ? games : games.slice(0, FIRST_GAMES)).map((g) => (
          <GameCard
            key={g.id}
            state={state}
            game={g}
            onOpen={() => onOpen(g)}
            onDelete={readOnly || g.fromPoolean ? undefined : () => {
              if (!confirm("Delete this game and all its stats?")) return
              setUndo({ game: g, index: state.games.findIndex((x) => x.id === g.id) })
              update((s) => ({ ...s, games: s.games.filter((x) => x.id !== g.id) }))
            }}
          />
        ))
      )}
      {games.length > FIRST_GAMES && JSON.stringify(filters) === JSON.stringify(EMPTY_FILTERS) && (
        <Button variant="outline" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer games" : `Show all ${games.length} games`}
        </Button>
      )}
    </div>
  )
}
