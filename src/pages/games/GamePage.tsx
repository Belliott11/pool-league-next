import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ChevronDown } from "lucide-react"
import { Explain } from "@/components/Explain"
import { TAB_LIST, TAB_TRIGGER } from "@/components/PanelGroup"
import { TeamsTab } from "./TeamsTab"
import { FlipDigits } from "@/components/FlipDigits"
import { TEAM } from "@/lib/teamColors"
import { cn } from "@/lib/utils"
import { EmptyState } from "@/components/EmptyState"
import { useEffect, useMemo, useRef, type ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ClipboardPenLine, Play, Share2 } from "lucide-react"
import { shareGameCard } from "@/lib/shareCard"
import { GameVideoPanel } from "@/components/GameVideoPanel"
import { ReviewsCard } from "./ReviewsCard"
import { DeservedScore } from "@/components/DeservedScore"
import { PointsRun } from "@/components/PointsRun"
import { MIN_BASKETS } from "@/lib/pointsRun"
import { timelineOf } from "@/lib/oddsTimeline"
import { RunCheck } from "@/components/RunCheck"
import { GameSummaryCard } from "@/components/GameSummaryCard"
import { GameDrama } from "@/components/Drama"
import { currentSet, rivalryOf } from "@/lib/seasonTeams"
import { OddsTimelineCard } from "@/components/OddsTimeline"
import { WatchContext, WatchTime } from "@/components/WatchTime"
import { GameFilm } from "@/components/FilmRoom"
import type { PlayerControl } from "@/components/YouTubePlayer"
import { JUMP_LEAD_SECONDS } from "@/lib/legacy-core"
import { gameVideoUrl } from "@/lib/video"
import { count } from "@/lib/beatRate"
import { predictionNote } from "@/lib/scorecard"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { useReadOnly } from "@/lib/mode"
import type { Update } from "@/lib/store"
import { GameTagsEditor } from "@/components/GameTags"
import { loadsFor, loadText } from "@/lib/dayLoad"
import { tipoffStatus } from "@/lib/matchupSets"
import { formatDateDisplay } from "@/lib/format"
import { GameReplay } from "@/components/GameReplay"
import { playerName } from "@/lib/players"
import {
  effectiveFgPct,
  formatVideoTime,
  gameDefenseStats,
  getGameStats,
  isBalancedGame,
  liveScoreOf,
  isLiveScoreOnly,
  pct,
  shootingStats,
  teamScore,
  trueShootingPct,
  twoWayScore,
  offensiveRating,
  defensiveRating,
} from "@/lib/stats"
import type { Game, PooleanState, ScoringEvent } from "@/lib/types"

// Labels for the tags the classic site's Stat Entry shows (SHOT_TYPES / CONTEST_LEVELS /
// TURNOVER_TYPES in app.js).
const SHOT_TYPE_LABELS: Record<string, string> = {
  catchAndShoot: "Catch-and-shoot",
  deepHeave: "Deep heave",
  drive: "Drive",
  move: "Move",
  dunk: "Dunk",
}
const CONTEST_LABELS: Record<string, string> = { beat: "Got beat", none: "No contest", light: "Light", medium: "Medium", heavy: "Heavy" }
const TURNOVER_TYPE_LABELS: Record<string, string> = {
  badPass: "Bad Pass",
  lostHandle: "Lost Handle",
  stripped: "Stripped",
  driveError: "Drive/Finish Error",
  decisionError: "Possession/Decision Error",
  other: "Other",
}

function names(state: PooleanState, ids: string[], fallback = "Team") {
  return ids.map((id) => playerName(state, id)).join(", ") || fallback
}

function fmtPct(v: number | null) {
  return v === null ? "-" : `${v}%`
}

function signed(n: number) {
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}`
}

// A section of the game page. `folded` starts it closed (a tap on its title opens it), so long sections do not make the page long.
function Panel({ title, hint, children, folded = false }: { title: string; hint?: string; children: ReactNode; folded?: boolean }) {
  return (
    <Card>
      <details open={!folded} className="group">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-2 px-(--card-spacing) [&::-webkit-details-marker]:hidden">
          <span className="flex flex-col gap-1">
            <span className="font-display font-semibold leading-none">{title}</span>
            {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
          </span>
          <ChevronDown aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4 px-(--card-spacing)">{children}</div>
      </details>
    </Card>
  )
}

function PlayerCell({ state, id }: { state: PooleanState; id: string }) {
  const name = playerName(state, id)
  return (
    <span className="flex items-center gap-2 font-medium">
      <PlayerAvatar id={id} name={name} size="sm" />
      {name}
    </span>
  )
}

function GameStats({ state, game }: { state: PooleanState; game: Game }) {
  const roster = [...game.teamA, ...game.teamB]
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Player</TableHead>
          <TableHead>Team</TableHead>
          <TableHead>PTS</TableHead>
          <TableHead>OREB</TableHead>
          <TableHead>DREB</TableHead>
          <TableHead>AST</TableHead>
          <TableHead>STL</TableHead>
          <TableHead>BLK</TableHead>
          <TableHead>TOV</TableHead>
          <TableHead>PF</TableHead>
          <TableHead>FG</TableHead>
          <TableHead>3PT</TableHead>
          <TableHead>FT</TableHead>
          <TableHead>eFG%</TableHead>
          <TableHead>TS%</TableHead>
          <TableHead>Pts Allowed</TableHead>
          <TableHead>Opp FG%</TableHead>
          <TableHead>Beaten</TableHead>
          <TableHead>Stops</TableHead>
          <TableHead>Off</TableHead>
          <TableHead>Def</TableHead>
          <TableHead>Two-Way</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {roster.map((id) => {
          const s = getGameStats(game, id)
          const sh = shootingStats(game, id)
          const def = gameDefenseStats(game, id)
          return (
            <TableRow key={id}>
              <TableCell>
                <PlayerCell state={state} id={id} />
              </TableCell>
              <TableCell className={game.teamA.includes(id) ? TEAM.A.text : TEAM.B.text}>{game.teamA.includes(id) ? "A" : "B"}</TableCell>
              <TableCell className="font-semibold tabular-nums">{s.pts}</TableCell>
              <TableCell>{s.oreb}</TableCell>
              <TableCell>{s.dreb}</TableCell>
              <TableCell>{s.ast}</TableCell>
              <TableCell>{s.stl}</TableCell>
              <TableCell>{s.blk}</TableCell>
              <TableCell>{s.tov}</TableCell>
              <TableCell>{s.pf}</TableCell>
              <TableCell>{sh.fgm}/{sh.fga}</TableCell>
              <TableCell>{sh.tpm}/{sh.tpa}</TableCell>
              <TableCell>{sh.ftm}/{sh.fta}</TableCell>
              <TableCell>{fmtPct(effectiveFgPct(sh.fgm, sh.tpm, sh.fga))}</TableCell>
              <TableCell>{fmtPct(trueShootingPct(s.pts, sh.fga, sh.fta))}</TableCell>
              <TableCell>{def.ptsAllowed}</TableCell>
              <TableCell>{fmtPct(pct(def.timesBeaten, def.timesBeaten + def.stops))}</TableCell>
              <TableCell>{count(def.timesBeaten)}</TableCell>
              <TableCell>{count(def.stops - def.beatMisses)}</TableCell>
              <TableCell className="tabular-nums">{signed(offensiveRating(s, sh))}</TableCell>
              <TableCell className="tabular-nums">{signed(defensiveRating(s, def))}</TableCell>
              <TableCell className="font-semibold tabular-nums">{signed(twoWayScore(s, sh, def))}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function ShotRow({ state, game, ev }: { state: PooleanState; game: Game; ev: ScoringEvent }) {
  const made = ev.made !== false
  const rebounder = ev.rebounderId
  const shotType = ev.dunk === true ? "dunk" : ev.shotType
  const sameTeam =
    rebounder &&
    ((game.teamA.includes(ev.scorerId) && game.teamA.includes(rebounder)) ||
      (game.teamB.includes(ev.scorerId) && game.teamB.includes(rebounder)))
  return (
    <TableRow>
      <TableCell>
        <PlayerCell state={state} id={ev.scorerId} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex flex-wrap gap-1">
          {made ? (
            <Badge className="bg-chart-2/15 text-chart-2">Make</Badge>
          ) : (
            <Badge variant="destructive">Miss</Badge>
          )}
          {ev.blockerId && <Badge variant="secondary">Blocked: {playerName(state, ev.blockerId)}</Badge>}
          {ev.turnoverEventId && <Badge variant="secondary">Out of bounds &rarr; TOV</Badge>}
          {rebounder && (
            <Badge variant="secondary">
              {sameTeam ? "OREB" : "DREB"}: {playerName(state, rebounder)}
            </Badge>
          )}
          {shotType && <Badge variant="secondary">{SHOT_TYPE_LABELS[shotType] ?? shotType}</Badge>}
          {ev.contestLevel && <Badge variant="secondary">{CONTEST_LABELS[ev.contestLevel]}</Badge>}
          {ev.shotLocation && <Badge variant="secondary">{ev.shotLocation.y >= 60 ? "3PT range" : "2PT range"}</Badge>}
        </span>
      </TableCell>
      <TableCell>{ev.points}</TableCell>
      <TableCell>{ev.assistId ? playerName(state, ev.assistId) : "-"}</TableCell>
      <TableCell>{ev.passerId && ev.passerId !== "none" ? playerName(state, ev.passerId) : "-"}</TableCell>
      <TableCell>{names(state, ev.defenderIds ?? [], "No defender")}</TableCell>
      <TableCell className="tabular-nums"><WatchTime t={ev.videoTime} /></TableCell>
    </TableRow>
  )
}

function ShotLog({ state, game }: { state: PooleanState; game: Game }) {
  if (game.scoringEvents.length === 0) return <EmptyState title="No shots recorded yet" hint="Log this game from film on the classic site and every shot shows up here." />
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Shooter</TableHead>
          <TableHead>Result</TableHead>
          <TableHead>Value</TableHead>
          <TableHead>Assist</TableHead>
          <TableHead>Passer</TableHead>
          <TableHead>Defender</TableHead>
          <TableHead>Time</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {game.scoringEvents.map((ev) => (
          <ShotRow key={ev.id} state={state} game={game} ev={ev} />
        ))}
      </TableBody>
    </Table>
  )
}

function OtherEvents({ state, game }: { state: PooleanState; game: Game }) {
  const rows = [
    ...game.turnoverEvents.map((ev) => ({
      verb: ev.missEventId ? "Missed out of bounds" : "Turnover",
      playerId: ev.playerId,
      opponentId: ev.opponentId,
      videoTime: ev.videoTime ?? null,
      note: [
        ev.stealEventId ? "via steal" : "",
        ev.turnoverType ? TURNOVER_TYPE_LABELS[ev.turnoverType] ?? ev.turnoverType : "",
      ]
        .filter(Boolean)
        .join(", "),
      key: ev.id,
    })),
    ...game.stealEvents.map((ev) => ({ verb: "Steal", playerId: ev.playerId, opponentId: ev.opponentId, videoTime: ev.videoTime ?? null, note: "", key: ev.id })),
    ...game.foulEvents.map((ev) => ({ verb: "Foul", playerId: ev.playerId, opponentId: ev.opponentId, videoTime: ev.videoTime ?? null, note: "", key: ev.id })),
  ].sort((a, b) => {
    if (a.videoTime === null) return b.videoTime === null ? 0 : 1
    if (b.videoTime === null) return -1
    return a.videoTime - b.videoTime
  })
  if (rows.length === 0) return <EmptyState title="No turnovers, steals, or fouls yet" hint="Mark them while logging this game and they list here." />
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Type</TableHead>
          <TableHead>Player</TableHead>
          <TableHead>Opponent</TableHead>
          <TableHead>Detail</TableHead>
          <TableHead>Time</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <TableCell>{r.verb}</TableCell>
            <TableCell>{playerName(state, r.playerId)}</TableCell>
            <TableCell>{r.opponentId ? playerName(state, r.opponentId) : "-"}</TableCell>
            <TableCell>{r.note || "-"}</TableCell>
            <TableCell className="tabular-nums"><WatchTime t={r.videoTime} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Reel({ state, game }: { state: PooleanState; game: Game }) {
  const rows = game.plays ?? []
  if (rows.length === 0) return <EmptyState title="No clips marked yet" hint="Mark a highlight or lowlight while logging this game and it lands here." />
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Type</TableHead>
          <TableHead>Start</TableHead>
          <TableHead>End</TableHead>
          <TableHead>Player</TableHead>
          <TableHead>Note</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((p) => (
          <TableRow key={p.id}>
            <TableCell>
              <Badge variant={p.type === "highlight" ? "default" : "destructive"}>
                {p.type === "highlight" ? "Highlight" : "Lowlight"}
              </Badge>
            </TableCell>
            <TableCell className="tabular-nums"><WatchTime t={p.start} end={p.end} /></TableCell>
            <TableCell className="tabular-nums">{formatVideoTime(p.end)}</TableCell>
            <TableCell>{p.playerId ? playerName(state, p.playerId) : "-"}</TableCell>
            <TableCell>{p.note || "-"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function TeamScore({ state, game, ids, label, score }: { state: PooleanState; game: Game; ids: string[]; label: string; score: number }) {
  const loads = useMemo(() => loadsFor(state, game), [state, game])
  return (
    <div className="flex flex-1 flex-col items-center gap-2 text-center">
      <span className={cn("text-sm font-semibold", label === "Team A" ? TEAM.A.text : TEAM.B.text)}>{label}</span>
      <span className="text-5xl">
        <FlipDigits value={score} />
      </span>
      <div className="flex flex-wrap justify-center gap-2">
        {ids.map((id) => (
          <span key={id} className="flex flex-col items-center gap-0.5 text-sm">
            <span className="flex items-center gap-1">
              <PlayerAvatar id={id} name={playerName(state, id)} size="sm" />
              {playerName(state, id)}
            </span>
            {loads?.get(id) && <span className="text-xs text-muted-foreground">{loadText(loads.get(id)!)}</span>}
          </span>
        ))}
      </div>
    </div>
  )
}

// Read-only version of the classic site's Stat Entry page for one game: scoreboard, everyone's
// line, the full shot log, turnovers/steals/fouls, defensive matchups, and the highlight reel.
// Editing (logging shots, assigning rosters) and the video player are not part of this app yet.
export function GamePage({ state, update, game, onBack, onStatEntry, onOpenGame, autoSeek }: { state: PooleanState; update: Update; game: Game; onBack: () => void; onStatEntry?: () => void; onOpenGame?: (g: Game) => void; autoSeek?: { time: number | null; n: number } | null }) {
  const readOnly = useReadOnly()
  const liveOnly = isLiveScoreOnly(game)
  const scoreA = liveOnly ? liveScoreOf(game, game.teamA) : teamScore(game, game.teamA)
  const scoreB = liveOnly ? liveScoreOf(game, game.teamB) : teamScore(game, game.teamB)
  const reviewed = game.scoringEvents.length > 0
  const piled = timelineOf(state, game).steps.length >= MIN_BASKETS
  const control = useRef<PlayerControl | null>(null)
  const videoBox = useRef<HTMLDivElement>(null)
  const hasVideo = !!gameVideoUrl(state, game)
  const tip = tipoffStatus(game)
  const teamSet = currentSet(state)
  const rivalry = teamSet && !teamSet.drafting && (game.date || "") >= teamSet.from ? rivalryOf(teamSet, game) : null
  // Event times are positions in the recording, so this plays from just before the moment.
  const clipTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  useEffect(() => () => clearInterval(clipTimer.current), [])
  // Plays one moment; with an end time it pauses there, and `then` runs when it does (to chain clips).
  const play = (t: number, end?: number, then?: () => void, exact = false) => {
    clearInterval(clipTimer.current)
    videoBox.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    // A tagged clip has its own start, so it begins exactly there; a single event starts a few seconds early.
    const lead = end === undefined && !exact ? JUMP_LEAD_SECONDS : 0
    control.current?.seek(Math.max(0, t - lead))
    if (end === undefined) return
    // Give the seek a moment to land, then watch the clock until the clip's end.
    const started = Date.now()
    clipTimer.current = setInterval(() => {
      const now = control.current?.time()
      if (now === undefined) return
      if ((now >= end && Date.now() - started > 800) || Date.now() - started > (end - t + 20) * 1000) {
        clearInterval(clipTimer.current)
        if (then) then()
        else control.current?.pause()
      }
    }, 250)
  }
  const watch = hasVideo ? (t: number, end?: number) => play(t, end) : null
  // Every tagged clip of this game, one after another.
  const playReel = () => {
    const clips = [...(game.plays ?? [])].sort((a, b) => a.start - b.start)
    const step = (i: number) => {
      if (i >= clips.length) return control.current?.pause()
      play(clips[i].start, clips[i].end, () => step(i + 1))
    }
    step(0)
  }
  // Opened from a "Jump" button elsewhere (a player's clips, play search): go to that moment once the video is ready.
  useEffect(() => {
    if (!autoSeek || autoSeek.time === null || !hasVideo) return
    let tries = 0
    const id = setInterval(() => {
      if (control.current || ++tries > 40) {
        clearInterval(id)
        // A Jump button names the exact moment, so start right there.
        if (control.current) play(autoSeek.time as number, undefined, undefined, true)
      }
    }, 250)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSeek?.n, hasVideo])

  return (
    <WatchContext.Provider value={watch}>
    <div className="anim-page flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>
          &larr; Back to Games
        </Button>
        <h2 className="font-display text-xl font-bold">{formatDateDisplay(game.date)}</h2>
        {game.notes && <span className="text-sm text-muted-foreground">{game.notes}</span>}
        {!readOnly && onStatEntry && (
          <Button size="sm" className="ml-auto" onClick={onStatEntry}>
            <ClipboardPenLine />
            Stat entry
          </Button>
        )}
        <Button size="sm" variant="outline" className={readOnly || !onStatEntry ? "ml-auto" : ""} onClick={() => void shareGameCard(state, game).catch(() => {})}>
          <Share2 aria-hidden />
          Share picture
        </Button>
        {game.stoppedEarly && <Badge variant="secondary">Stopped Early</Badge>}
        {rivalry && (
          <Badge variant="outline">
            Rivalry game: {rivalry.a.name} vs {rivalry.b.name}, counts double
          </Badge>
        )}
        {!isBalancedGame(game) && (
          <Badge variant="secondary">
            {game.teamA.length}v{game.teamB.length}
          </Badge>
        )}
      </div>

      {!readOnly && tip.assigned < tip.total && (
        <p role="alert" className="rounded-lg border border-gold px-3 py-2 text-sm text-gold">
          No matchups logged at tip-off: {tip.assigned} of {tip.total} defenders assigned.{onStatEntry ? " Add them in Stat Entry." : ""}
        </p>
      )}
      {!readOnly && <GameTagsEditor key={game.id} game={game} update={update} state={state} />}
      {/* The score, the pre-game call and the game's lines in one card, so the video comes up sooner. */}
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-around gap-4">
            <TeamScore state={state} game={game} ids={game.teamA} label="Team A" score={scoreA} />
            <span className="text-muted-foreground">vs.</span>
            <TeamScore state={state} game={game} ids={game.teamB} label="Team B" score={scoreB} />
          </div>
          {predictionNote(game) && <p className="text-center text-sm text-muted-foreground">{predictionNote(game)}{!game.prediction && <Explain term="Pre-game call" className="ml-1" />}</p>}
          <GameSummaryCard state={state} game={game} />
          {!game.liveInProgress && <GameDrama state={state} game={game} />}
        </CardContent>
      </Card>

      <div ref={videoBox}>
        <GameVideoPanel state={state} game={game} update={update} readOnly={readOnly} control={control} />
      </div>
      <ReviewsCard state={state} game={game} update={update} readOnly={readOnly} control={control} hasVideo={hasVideo} scrollToVideo={() => videoBox.current?.scrollIntoView({ behavior: "smooth", block: "center" })} />

      <Tabs defaultValue={reviewed ? "stats" : "teams"} className="gap-4">
        <TabsList {...TAB_LIST}>
          <TabsTrigger value="teams" {...TAB_TRIGGER}>Teams</TabsTrigger>
          <TabsTrigger value="odds" {...TAB_TRIGGER}>Odds</TabsTrigger>
          <TabsTrigger value="stats" {...TAB_TRIGGER}>Stats</TabsTrigger>
          <TabsTrigger value="shots" {...TAB_TRIGGER}>Shots</TabsTrigger>
          <TabsTrigger value="reel" {...TAB_TRIGGER}>Reel</TabsTrigger>
          {reviewed && hasVideo && (
            <TabsTrigger value="film" {...TAB_TRIGGER}>
              Film
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="teams">
          <TeamsTab state={state} game={game} onOpenGame={onOpenGame} />
        </TabsContent>
        <TabsContent value="odds">
          {/* Not inside a Card: a card clips what overflows it, and that stops the chart from staying pinned while the list scrolls. */}
          <section className="flex flex-col gap-2">
            <h3 className="font-display text-base font-bold">How the odds moved</h3>
            <OddsTimelineCard state={state} game={game} />
          </section>
        </TabsContent>
        <TabsContent value="stats">
          {!reviewed ? (
            <Card>
              <CardContent>
                <EmptyState title="No stats for this game yet" hint={readOnly ? "The box score fills in once the editor logs this game's shots." : "Open Stat entry to log its shots while you watch the video, and the box score fills in."} />
              </CardContent>
            </Card>
          ) : (
            <Panel
              title="Game Stats"
              hint="Everyone's line, from the shot log. Two-Way adds offense and defense into one number."
            >
              <GameStats state={state} game={game} />
            </Panel>
          )}
        </TabsContent>
        <TabsContent value="shots">
          {!reviewed ? (
            <div className="flex flex-col gap-4">
              {piled && (
                <Panel title="How the points piled up" hint="Every scorer's points, basket by basket.">
                  <PointsRun state={state} game={game} />
                </Panel>
              )}
              <Card>
                <CardContent>
                  <EmptyState title="No stats for this game yet" hint={readOnly ? "The box score fills in once the editor logs this game's shots." : "Open Stat entry to log its shots while you watch the video, and the box score fills in."} />
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <Panel title="Replay the game" hint="Every shot in order, where it was taken.">
                <GameReplay state={state} game={game} />
              </Panel>
              {piled && (
                <Panel title="How the points piled up" hint="Every scorer's points, basket by basket.">
                  <PointsRun state={state} game={game} />
                </Panel>
              )}
              {!game.stoppedEarly && (
                <Panel title="Deserved score" hint="The score against what each team's shots were worth.">
                  <DeservedScore state={state} game={game} />
                </Panel>
              )}
              <Panel folded title="Was that run real?" hint="The longest run of baskets, against chance.">
                <RunCheck state={state} game={game} />
              </Panel>
              <Panel folded title="Shot Log" hint="Every shot, with the defender and any assist.">
                <ShotLog state={state} game={game} />
              </Panel>
              <Panel folded title="Other Events" hint="Turnovers, steals and fouls.">
                <OtherEvents state={state} game={game} />
              </Panel>
            </div>
          )}
        </TabsContent>
        {reviewed && hasVideo && (
          <TabsContent value="film">
            <GameFilm state={state} game={game} />
          </TabsContent>
        )}
        <TabsContent value="reel">
          {!reviewed ? (
            <Card>
              <CardContent>
                <EmptyState title="No stats for this game yet" hint={readOnly ? "The box score fills in once the editor logs this game's shots." : "Open Stat entry to log its shots while you watch the video, and the box score fills in."} />
              </CardContent>
            </Card>
          ) : (
            <Panel title="Highlight / Lowlight Reel">
              {hasVideo && (game.plays ?? []).length > 0 && (
                <Button size="sm" variant="outline" className="self-start" onClick={playReel}>
                  <Play aria-hidden /> Play all clips
                </Button>
              )}
              <Reel state={state} game={game} />
            </Panel>
          )}
        </TabsContent>
      </Tabs>
    </div>
    </WatchContext.Provider>
  )
}
