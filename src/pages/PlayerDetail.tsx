import { myPlayerId, useWho } from "@/lib/identity"
import { SITE } from "@/lib/site"
import { ShotVolumeCard } from "@/components/ShotVolume"
import { GuardedShootingCard } from "@/components/GuardedShooting"
import { ShotQualityCard } from "@/components/ShotQuality"
import { ScoreSplitsCard } from "@/components/ScoreSplits"
import { TripPaceCard } from "@/components/TripPace"
import { ShotMixCard } from "@/components/ShotMix"
import { HotColdCard } from "@/components/HotCold"
import { RidingOnCard } from "@/components/RidingOn"
import { ResultStripCard } from "@/components/ResultStrip"
import { RankLadderCard } from "@/components/RankLadder"
import { DRAWN, type DrawnProps } from "@/components/PlayerCharts"
import { DefenseMapCard } from "@/components/DefenseMap"
import { GameDotsCard } from "@/components/GameDots"
import { PointShareCard } from "@/components/PointShare"
import { TakeawaysCard } from "@/components/Takeaways"
import { PassMapCard } from "@/components/PassMap"
import { RoleMapCard } from "@/components/RoleMap"
import { StyleMapCard } from "@/components/StyleMap"
import { TripFlowCard } from "@/components/TripFlow"
import { PassingWebCard } from "@/components/PassingWeb"
import { BounceBackCard } from "@/components/BounceBack"
import { PlayerShapeCard } from "@/components/PlayerShape"
import { SummerCalendarCard } from "@/components/SummerCalendar"
import { WinRaceCard } from "@/components/WinRace"
import { OddsRaceCard } from "@/components/OddsRace"
import { PointsRecipeCard } from "@/components/PointsRecipe"
import { PartnerGridCard } from "@/components/PartnerGrid"
import { BeatGridCard } from "@/components/BeatGrid"
import { ValueMapCard } from "@/components/ValueMap"
import { ThreeWorth } from "@/components/ThreeWorth"
import { MissMapCard } from "@/components/MissMap"
import { TurnoverKindsCard } from "@/components/TurnoverKinds"
import { PlayerPointsAdded } from "@/components/PointsAdded"
import { PlayerFormCard } from "@/components/FormRating"
import { NightReportCard } from "@/components/NightReport"
import { cardReady } from "@/lib/waitingCards"
import { PlayerFatigue } from "@/components/Fatigue"
import { PlayerTeammates } from "@/components/Teammates"
import { TriosCard } from "@/components/Trios"
import { LineupLabCard } from "@/components/LineupLab"
import { NetRatingCard } from "@/components/NetRating"
import { GameplanCard } from "@/components/Gameplan"
import { LeagueTwinsCard } from "@/components/LeagueTwins"
import { PlayerYearOverYear } from "@/components/YearOverYear"
import { PlayerRead } from "@/pages/PlayerRead"
import { PlayerCompare } from "@/pages/PlayerCompare"
import { SeasonSwitch } from "@/components/SeasonSwitch"
import { seasonView } from "@/lib/season"
import { useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { resolvePlayer } from "@/lib/players"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PanelBoundary } from "@/components/PanelBoundary"
import { PanelGroup } from "@/components/PanelGroup"
import { arrange, PLAYER_DROP, PLAYER_GROUPS, placeOf } from "@/lib/panelGroups"
import { ClipStrip } from "@/components/ClipTile"
import { PlayerHero } from "@/components/PlayerHero"
import { bestClips } from "@/lib/clips"
import { PlayerGameFlow } from "@/pages/PlayerGameFlow"
import { PlayerInsight } from "@/pages/PlayerInsight"
import { PlayerBeatRate } from "@/pages/leaderboard/BeatRatePanel"
import { PlayerDefense } from "@/pages/PlayerDefense"
import { ScoutingCard } from "@/pages/ScoutingCard"
import type { Update } from "@/lib/store"
import { PlayerOldSite } from "@/pages/PlayerOldSite"
import { LeagueRank } from "@/pages/leaderboard/native"
import { Panel } from "@/components/Panel"
import { PanelSearch, type JumpItem } from "@/components/PanelSearch"
import { StatLegend } from "@/components/StatLegend"
import { ChevronRight } from "lucide-react"
import { IconChip } from "@/components/IconChip"
import { panelIcon, sectionIcon } from "@/lib/panelIcons"
import { PlayerGlance } from "@/pages/PlayerGlance"
import { Challenges } from "@/components/Challenges"
import { FocusCard } from "@/components/FocusCard"
import { SummerGoals } from "@/components/SummerGoals"
import { PlayerFilm } from "@/components/FilmRoom"
import { PageTabs, TabGroup, useJumpTab } from "@/components/PageTabs"
import { PlayerMilestones } from "@/components/Milestones"
import { PlayerReviews } from "@/components/ReviewRecord"
import { syncLegacyFor } from "@/lib/legacy"
import {
  PLAYER_PANELS,
  qualifyingGamesForPlayer,
  teamScore,
  computeLeaderboard,
  computePlayerSectionTeasers,
  downloadTradingCard,
  renderPlayerRankPill,
} from "@/lib/legacy-core"
import type { Toggles } from "@/lib/toggles"
import type { PooleanState } from "@/lib/types"

interface PlayerPanelSpec {
  title: string
  hint: string
  tag: string | null
  open: boolean
  section: string
  order: number
  html: string
  render: (pid: string) => void
  wires: { id: string; evt: string; handler: (e: Event) => void }[]
}

const PANELS = PLAYER_PANELS as PlayerPanelSpec[]

// The classic Player tab's seven groups. The page shows them as tabs after Overview; the smaller ones share a tab.
const SECTIONS: { key: string; title: string }[] = [
  { key: "shooting", title: "Shooting" },
  { key: "defense", title: "Defense" },
  { key: "passing", title: "Passing & Ball Security" },
  { key: "winning", title: "Winning" },
  { key: "matchups", title: "Matchups" },
  { key: "team", title: "Team Context" },
  { key: "trends", title: "Trends & History" },
  { key: "media", title: "Media & Log" },
]

// One panel drawn by the classic render function into the panel's original markup (kept under
// .legacy, the scoped classic stylesheet). Re-runs when the player, data, or a toggle changes.
function PlayerPanelBody({ spec, pid, version, opened }: { spec: PlayerPanelSpec; pid: string; version: unknown; opened: number }) {
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    spec.wires.forEach((w) => document.getElementById(w.id)?.addEventListener(w.evt, w.handler, { signal: ctl.signal }))
    return () => ctl.abort()
  }, [spec])
  useEffect(() => {
    try {
      spec.render(pid)
      setError(null)
    } catch (e) {
      console.error(`Player panel "${spec.title}" failed`, e)
      setError(String(e))
    }
  }, [spec, pid, version, opened])
  return (
    <>
      {error && <p className="text-sm text-destructive">This panel hit an error: {error}</p>}
      <div className="legacy" dangerouslySetInnerHTML={{ __html: spec.html }} />
    </>
  )
}

function PlayerPanel({ spec, pid, version, drawn }: { spec: PlayerPanelSpec; pid: string; version: unknown; drawn: DrawnProps }) {
  // Charts draw to their container's width, which is 0 while a panel is closed: draw again on open.
  const [opened, setOpened] = useState(0)
  return (
    <details
      open={spec.open}
      className="group scroll-mt-20 rounded-xl border bg-card"
      data-player-panel={spec.title}
      onToggle={(e) => e.currentTarget.open && setOpened((n) => n + 1)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
        <IconChip icon={panelIcon(spec.title, spec.section)} />
        <h3 className="font-display text-base font-bold">{spec.title}</h3>
        {spec.tag && <Badge variant="secondary">{spec.tag}</Badge>}
      </summary>
      <div className="flex min-w-0 flex-col gap-3 p-4 pt-0">
        {DRAWN[spec.title] ? DRAWN[spec.title].draw(drawn) : (
          <>
            {spec.hint && <p className="text-sm text-muted-foreground">{spec.hint}</p>}
            <PlayerPanelBody spec={spec} pid={pid} version={version} opened={opened} />
          </>
        )}
      </div>
    </details>
  )
}

// A panel in DRAWN is a chart that took the old table's place: same tab, same name in search, its own words.
function Panels({ section, pid, version, state, onOpenPlayer }: { section: string; pid: string; version: unknown; state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const drawn: DrawnProps = { state, pid, version, onOpenPlayer }
  const layout = useMemo(() => arrange(PANELS, PLAYER_GROUPS, { drop: PLAYER_DROP }), [])
  const body = (p: PlayerPanelSpec, opened: number) => (DRAWN[p.title] ? DRAWN[p.title].draw(drawn) : p.title === "League Rank" ? <LeagueRank pid={pid} /> : <PlayerPanelBody spec={p} pid={pid} version={version} opened={opened} />)
  const entries = layout.get(section) ?? []
  return (
    <>
      {entries.map((p) =>
        p.group ? (
          <PanelBoundary key={p.group.id} title={p.group.title}>
            <PanelGroup title={p.group.title} section={section} frame={entries.length === 1 ? "flat" : "details"} tabs={p.members!.map((m) => ({ title: m.title, label: DRAWN[m.title]?.label ?? m.label, hint: DRAWN[m.title] ? undefined : m.item.hint, tag: m.item.tag, node: (opened) => body(m.item, opened) }))} />
          </PanelBoundary>
        ) : (
          <PanelBoundary key={p.item!.title} title={p.item!.title}>
            {p.item!.title === "League Rank" ? (
              <Panel title={p.item!.title} hint={p.item!.hint}>
                <LeagueRank pid={pid} />
              </Panel>
            ) : (
              <PlayerPanel spec={p.item!} pid={pid} version={version} drawn={drawn} />
            )}
          </PanelBoundary>
        ),
      )}
    </>
  )
}

const TABS: { key: string; title: string; sections: string[] }[] = [
  { key: "overview", title: "Overview", sections: ["overview"] },
  { key: "shooting", title: "Shooting", sections: ["shooting"] },
  { key: "defense", title: "Defense", sections: ["defense"] },
  { key: "passing", title: "Passing", sections: ["passing"] },
  { key: "winning", title: "Winning", sections: ["winning"] },
  { key: "matchups", title: "Matchups", sections: ["matchups", "team"] },
  { key: "history", title: "History", sections: ["trends", "media"] },
  { key: "film", title: "Film", sections: [] },
]
const tabOf = (section: string) => TABS.find((t) => t.sections.includes(section))?.key ?? "overview"

const JUMP_ITEMS: JumpItem[] = PANELS.filter((p) => !PLAYER_DROP.has(p.title)).map((p) => {
  const g = placeOf(p.title, PLAYER_GROUPS)
  const home = g?.home ?? p.section
  return { title: p.title, group: `${SECTIONS.find((s) => s.key === home)?.title ?? "Overview"}${g ? `, ${g.title}` : ""}`, sectionId: `section-${home}`, hint: p.hint }
}).concat([{ title: "How the ball gets lost", group: "Passing & Ball Security", sectionId: "section-passing", hint: "Every live-ball turnover by kind, with the film: bad passes, lost handles, strips." }])

function fmtRate(v: number) {
  return v.toFixed(1)
}

export function PlayerDetailPage({
  state,
  toggles,
  playerId,
  onChangePlayer,
  update,
  setToggles,
}: {
  state: PooleanState
  toggles: Toggles
  playerId: string | null
  onChangePlayer: (id: string) => void
  update?: Update
  setToggles?: (t: Toggles) => void
}) {
  // The classic compute layer keeps its own copy of the state; refresh it before anything renders.
  syncLegacyFor(state, toggles)
  const version = useMemo(() => ({ state, toggles }), [state, toggles])
  // This season's games for the panels about how they are playing now (see season.ts); their old-site record keeps every result.
  const season = useMemo(() => seasonView(state, toggles.pastSeasons), [state, toggles.pastSeasons])

  // A link names a player by slug. Resolve it forgivingly ("ian" finds "g-ian"); a slug that matches nobody is said so
  // below, never answered with some other player's page.
  const me = myPlayerId(useWho(), state.players)
  const resolved = playerId ? resolvePlayer(state, playerId) : null
  const unknownLink = !!playerId && !resolved
  const player = resolved ?? (playerId ? null : (state.players[0] ?? null))
  const pid = player?.id ?? null
  const clips = useMemo(() => (pid ? bestClips(season, { pid, limit: 4 }) : []), [season, pid])
  const row = pid ? (computeLeaderboard() as { player: { id: string }; wins: number; losses: number; ties: number; rate: { pts: number }; offRatingPer25: number; twoWayPer25: number }[]).find((r) => r.player.id === pid) : null
  // Result of each of the last ten counted games, oldest first, for the form strip in the header.
  const form: ("W" | "L" | "T")[] = pid
    ? [...(qualifyingGamesForPlayer(pid) as { date?: string; teamA: string[]; teamB: string[] }[])]
        .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
        .slice(-10)
        .map((g) => {
          const mine = g.teamA.includes(pid) ? g.teamA : g.teamB
          const theirs = mine === g.teamA ? g.teamB : g.teamA
          const a = teamScore(g, mine) as number
          const b = teamScore(g, theirs) as number
          return a > b ? "W" : a < b ? "L" : "T"
        })
    : []
  const teasers = pid ? (computePlayerSectionTeasers(pid) as Record<string, string>) : {}

  useEffect(() => {
    if (pid) renderPlayerRankPill(pid)
  }, [pid, version])

  // "Jump to a panel" names the group it is in; show that group's tab.
  const [tab, setTab] = useJumpTab("overview", (id) => (id.startsWith("section-") ? tabOf(id.slice(8)) : null), "player")

  if (unknownLink) {
    return (
      <div className="flex flex-col gap-3">
        <p>
          No player matches <span className="font-semibold">&quot;{playerId}&quot;</span>. The link may be mistyped. Pick someone:
        </p>
        <div className="flex flex-wrap gap-2">
          {state.players.map((p) => (
            <Button key={p.id} size="sm" variant="outline" onClick={() => onChangePlayer(p.id)}>
              {p.name}
            </Button>
          ))}
        </div>
      </div>
    )
  }
  if (!player || !pid) return <p className="text-muted-foreground">No players yet. Add one in the Players tab, then pick them here.</p>

  const played = !!row && row.wins + row.losses + row.ties > 0
  const record = played ? `${row.wins}-${row.losses}${row.ties ? `-${row.ties}` : ""}` : null

  async function share() {
    const url = `${SITE}#player=${encodeURIComponent(pid!)}`
    const text = played ? `${player!.name}: ${record}, ${fmtRate(row.twoWayPer25)} Two-Way/G` : player!.name
    if (navigator.share) {
      try {
        await navigator.share({ title: "Poolean Intel", text, url })
        return
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return
      }
    }
    await navigator.clipboard?.writeText(`${text}\n${url}`)
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={pid} onValueChange={(id) => id && onChangePlayer(id)}>
          <SelectTrigger className="w-56" aria-label="Choose a player">
            <SelectValue placeholder="Pick a player">{player.name}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {state.players.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {me && me !== pid && (
          <Button size="sm" variant="ghost" onClick={() => onChangePlayer(me)}>
            Back to you
          </Button>
        )}
      </div>

      <SeasonSwitch state={state} toggles={toggles} setToggles={setToggles} />

      <PlayerHero
        pid={pid}
        name={player.name}
        form={form}
        stats={played ? { twoWay: fmtRate(row.twoWayPer25), record: record!, pts: fmtRate(row.rate.pts), off: fmtRate(row.offRatingPer25) } : null}
        onShare={share}
        onCard={() => downloadTradingCard(pid)}
        state={season}
        clip={clips[0]}
      />

      <PlayerGlance state={season} pid={pid} />
      <NightReportCard state={state} pid={pid} />
      <FocusCard key={`focus-${pid}`} state={state} pid={pid} scouted={season} />
      <SummerGoals state={state} pid={pid} scouted={season} />
      <Challenges key={`ch-${pid}`} state={state} pid={pid} />

      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <PanelSearch items={JUMP_ITEMS} placeholder="Jump to a panel, such as shot chart or tips (press /)" />
        </div>
        <StatLegend />
      </div>

      <PageTabs id="player" label="Player sections" tabs={TABS} value={tab} onChange={setTab}>
        {tab === "overview" && (
          <>
            <PlayerRead state={state} season={season} pid={pid} />
            <ClipStrip state={season} clips={clips.slice(1)} />
            <PlayerCompare key={pid} state={season} pid={pid} />
            <Panels section="overview" pid={pid} version={version} state={season} onOpenPlayer={onChangePlayer} />
            <ScoutingCard state={season} pid={pid} update={update} />
            <PlayerShapeCard state={season} pid={pid} />
            <RankLadderCard key={`ladder-${pid}`} state={state} pid={pid} />
            <PlayerYearOverYear state={state} pid={pid} />
          </>
        )}
        {tab === "film" && <PlayerFilm state={state} pid={pid} />}
        {TABS.find((t) => t.key === tab)!
          .sections.filter((k) => k !== "overview")
          .map((k, i, all) => (
            <TabGroup key={k} id={`section-${k}`} title={all.length > 1 || i > 0 ? SECTIONS.find((s) => s.key === k)!.title : null} icon={sectionIcon(k)} teaser={teasers[k] ?? ""}>
              <Panels section={k} pid={pid} version={version} state={season} onOpenPlayer={onChangePlayer} />
              {/* Grouped by topic with the classic panels first and the newer cards after them (asked 2026-11-29). */}
              {k === "shooting" && <ShotVolumeCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <GuardedShootingCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <ShotQualityCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <ScoreSplitsCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <TripPaceCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <ShotMixCard key={`mix-${pid}`} state={season} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && cardReady("hotCold", season) && <HotColdCard state={season} pid={pid} />}
              {k === "shooting" && <PointsRecipeCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <PointShareCard key={`share-${pid}`} state={season} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "shooting" && <ValueMapCard state={season} pid={pid} />}
              {k === "shooting" && <ThreeWorth state={state} pid={pid} />}
              {k === "shooting" && <MissMapCard state={state} pid={pid} />}
              {k === "defense" && <PlayerBeatRate state={season} pid={pid} />}
              {k === "defense" && <PlayerDefense state={season} pid={pid} />}
              {k === "defense" && <DefenseMapCard state={season} pid={pid} />}
              {k === "defense" && <TakeawaysCard key={`take-${pid}`} state={season} pid={pid} />}
              {k === "passing" && <TurnoverKindsCard state={season} pid={pid} />}
              {k === "passing" && <PassingWebCard key={pid} state={season} pid={pid} />}
              {k === "passing" && <PassMapCard state={season} pid={pid} />}
              {k === "passing" && <RoleMapCard state={season} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "winning" && <PlayerPointsAdded state={season} pid={pid} />}
              {k === "winning" && <NetRatingCard state={season} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "winning" && <OddsRaceCard key={`odds-${pid}`} state={state} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "winning" && <TripFlowCard state={season} pid={pid} />}
              {k === "winning" && <RidingOnCard key={`riding-${pid}`} state={season} pid={pid} />}
              {k === "winning" && <PlayerInsight state={season} pid={pid} />}
              {k === "matchups" && <PlayerTeammates state={season} pid={pid} />}
              {k === "matchups" && <TriosCard state={state} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "matchups" && cardReady("lineups", season) && <LineupLabCard state={season} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "matchups" && <PartnerGridCard state={state} pid={pid} />}
              {k === "matchups" && <BeatGridCard state={state} pid={pid} />}
              {k === "matchups" && <StyleMapCard state={season} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "matchups" && <GameplanCard key={`plan-${pid}`} state={state} pid={pid} />}
              {k === "matchups" && <LeagueTwinsCard state={state} pid={pid} onOpenPlayer={onChangePlayer} />}
              {k === "trends" && (
                <>
                  <PlayerMilestones key={pid} state={state} pid={pid} />
                  <SummerCalendarCard key={`cal-${pid}`} state={state} pid={pid} />
                  <WinRaceCard key={`race-${pid}`} state={state} pid={pid} />
                  <ResultStripCard state={state} pid={pid} />
                  <PlayerFormCard state={season} pid={pid} />
                  <GameDotsCard key={`dots-${pid}`} state={season} pid={pid} />
                  {cardReady("tire", state) && <PlayerFatigue state={season} pid={pid} />}
                  <BounceBackCard state={season} highlight={pid} onOpenPlayer={onChangePlayer} />
                  <PlayerReviews state={state} pid={pid} />
                  <PlayerGameFlow state={season} pid={pid} />
                  <PlayerOldSite state={state} pid={pid} />
                </>
              )}
            </TabGroup>
          ))}
      </PageTabs>
    </div>
  )
}
