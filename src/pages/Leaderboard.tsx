import { SeasonSwitch } from "@/components/SeasonSwitch"
import { EvenTeamsCard } from "@/components/EvenTeams"
import { PanelGroup, ViewTabs } from "@/components/PanelGroup"
import { ScheduleCard } from "@/components/Schedule"
import { TriosCard } from "@/components/Trios"
import { LineupLabCard } from "@/components/LineupLab"
import { NetRatingCard } from "@/components/NetRating"
import { StatSignalCard } from "@/components/StatSignal"
import { RankBoardCard } from "@/components/RankBoard"
import { seasonView } from "@/lib/season"
import { AdvancedReads } from "./leaderboard/AdvancedReads"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { PageTabs, TabGroup, useJumpTab } from "@/components/PageTabs"
import { LeagueGlance } from "./leaderboard/LeagueGlance"
import { sectionIcon } from "@/lib/panelIcons"
import { syncLegacyFor } from "@/lib/legacy"
import type { Toggles } from "@/lib/toggles"
import { computeLeaderboardSectionTeasers } from "@/lib/legacy-core"
import type { PooleanState } from "@/lib/types"
import hints from "@/data/panel-hints.json"
import { MOUNT_PANELS, TABLE_PANELS } from "@/lib/legacy-core"
import { LEADERBOARD_DROP, LEADERBOARD_GROUPS, placeOf } from "@/lib/panelGroups"
import { PanelSearch, type JumpItem } from "@/components/PanelSearch"
import { useReadOnly } from "@/lib/mode"
import { StatLegend } from "@/components/StatLegend"
import { LegacyPanels, waitingPanels } from "./leaderboard/LegacyTablePanels"
import { LaneBars } from "./leaderboard/LaneBars"
import { SeasonRates } from "./leaderboard/SeasonRates"
import { GameFlowCard } from "./leaderboard/GameFlowCard"
import { DecidedCard, PassingInsightCard } from "./leaderboard/InsightCard"
import { DeepDiveCard } from "./leaderboard/DeepDiveCard"
import { ThreeWorth } from "@/components/ThreeWorth"
import { MissMapCard } from "@/components/MissMap"
import { TurnoverKindsCard } from "@/components/TurnoverKinds"
import { ShotVolumeCard } from "@/components/ShotVolume"
import { GuardedShootingCard } from "@/components/GuardedShooting"
import { ShotQualityCard } from "@/components/ShotQuality"
import { ScoreSplitsCard } from "@/components/ScoreSplits"
import { TripPaceCard } from "@/components/TripPace"
import { ShotMixCard } from "@/components/ShotMix"
import { DistanceGridCard } from "@/components/DistanceGrid"
import { ShotCurveCard } from "@/components/ShotCurve"
import { DirectionCard } from "@/components/Direction"
import { SecondChancesCard } from "@/components/SecondChances"
import { ShotGridCard } from "@/components/ShotGrid"
import { DefenseLoadCard } from "@/components/DefenseLoad"
import { DefenseMapCard } from "@/components/DefenseMap"
import { PassMapCard } from "@/components/PassMap"
import { RoleMapCard } from "@/components/RoleMap"
import { StyleMapCard } from "@/components/StyleMap"
import { LeadTrackerCard } from "@/components/LeadTracker"
import { HeartbeatCard } from "@/components/Heartbeat"
import { HotColdCard } from "@/components/HotCold"
import { RidingOnCard } from "@/components/RidingOn"
import { ResultStripCard } from "@/components/ResultStrip"
import { RankLadderCard } from "@/components/RankLadder"
import { GameDotsCard } from "@/components/GameDots"
import { PointShareCard } from "@/components/PointShare"
import { ScoreMapCard } from "@/components/ScoreMap"
import { BoardsCard, CompanyCard, ContestsCard, MissesOutCard, SelfMadeCard, ShotMakingCard } from "@/components/TableCharts"
import { TakeawaysCard } from "@/components/Takeaways"
import { TurnoutCard } from "@/components/Turnout"
import { TripFlowCard } from "@/components/TripFlow"
import { PassingWebCard } from "@/components/PassingWeb"
import { WinRaceCard } from "@/components/WinRace"
import { OddsRaceCard } from "@/components/OddsRace"
import { RankRaceCard } from "@/components/RankRace"
import { SpotOwnersCard } from "@/components/SpotOwners"
import { PointsRecipeCard } from "@/components/PointsRecipe"
import { PartnerGridCard } from "@/components/PartnerGrid"
import { BeatGridCard } from "@/components/BeatGrid"
import { ShotSheetCard } from "@/components/ShotSheet"
import { BounceBackCard } from "@/components/BounceBack"
import { PointsAddedCard } from "@/components/PointsAdded"
import { WinChancePlaysCard } from "@/components/WinChancePlays"
import { FormRatingCard } from "@/components/FormRating"
import { RuleChangeCard } from "@/components/RuleChanges"
import { WeatherCard } from "@/components/WeatherCard"
import { ImprovingCard } from "@/components/Improving"
import { FatigueCard } from "@/components/Fatigue"
import { RingRustCard } from "@/components/RingRust"
import { CalibrationCard } from "./leaderboard/CalibrationCard"
import { FormVsReadCard } from "./leaderboard/FormVsReadCard"
import { OddsScoreCard } from "./leaderboard/OddsScoreCard"
import { PlayerSimCard } from "./leaderboard/PlayerSimCard"

// The classic Leaderboard tab's groups. The page shows them in tabs after Overview (TABS below).
const SECTIONS: { key: string; title: string }[] = [
  { key: "shooting", title: "Shooting" },
  { key: "passing", title: "Passing & Turnovers" },
  { key: "defense", title: "Defense" },
  { key: "rebounding", title: "Rebounding" },
  { key: "winning", title: "Winning" },
  { key: "matchups", title: "Matchups" },
  { key: "comparison", title: "Player Shape & Trends" },
  { key: "media", title: "History & Media" },
  { key: "style", title: "Play Style & Models" },
]

// Models are developer views, so the section is for editors only.
const EDITOR_ONLY = new Set(["style"])
const DEFENSE_TEASER = "Who defends well, who gets beat, and how hard the shots they face are"
const TEASERS: Record<string, string> = {
  passing: "Assists, who passes to whom, shots set up and every kind of turnover",
  rebounding: "Rebounds per chance, rebound battles and second chances",
  winning: "Points added, win chance added, close games and what decided each game",
  comparison: "Player shape, how players moved over the season, form and who's improving, tiredness and rule changes",
}
const HINTS = hints as Record<string, { hint: string }>
const sectionTitle = (key: string) => SECTIONS.find((s) => s.key === key)?.title ?? key
const JUMP_ITEMS: JumpItem[] = [
  { title: "Two-Way Ranking", group: "Top of the page", sectionId: "lb-section-overview", hint: "Every player ranked by Two-Way/G" },
  { title: "Season Rates (Individual)", group: "Top of the page", sectionId: "lb-section-overview", hint: "The full stat table" },
  { title: "Who takes on the most", group: "Defense", sectionId: "lb-section-defense", hint: "Defensive load: share of the guarding against points saved" },
  { title: "Shot types", group: "Shooting", sectionId: "lb-section-shooting", hint: "Points a shot by kind of shot, for every player" },
  { title: "Shot distance", group: "Shooting", sectionId: "lb-section-shooting", hint: "Points a shot from close, longer 2s, the line and deep, for every player" },
  { title: "What a shot is worth by distance", group: "Shooting", sectionId: "lb-section-shooting", hint: "The league's points a shot from the rim out to deep" },
  { title: "Shot distance against", group: "Defense", sectionId: "lb-section-defense", hint: "Points allowed a shot by distance, for every defender" },
  { title: "Shooting & Wins by Direction", group: "Shooting", sectionId: "lb-section-shooting", hint: "Shooting and winning toward each end of the pool" },
  { title: "Second-Chance Conversion", group: "Rebounding", sectionId: "lb-section-rebounding", hint: "Offensive rebounds, and how many became a basket" },
  { title: "Everyone's shots", group: "Shooting", sectionId: "lb-section-shooting", hint: "A small court for every player, side by side" },
  { title: "Who beats whom", group: "Matchups", sectionId: "lb-section-matchups", hint: "Everyone's record against everyone else" },
  { title: "Who owns which spot", group: "Shooting", sectionId: "lb-section-shooting", hint: "Who has scored the most from each part of the court" },
  { title: "Wins against the odds", group: "Winning", sectionId: "lb-section-winning", hint: "Who won more than the pre-game odds expected, night by night" },
  { title: "Power rankings, night by night", group: "History", sectionId: "lb-section-media", hint: "Who the room put first each night last summer, and everyone's line" },
  { title: "Lead tracker", group: "Winning", sectionId: "lb-section-winning", hint: "Who led every filmed game, and the biggest comebacks" },
  { title: "How the ball gets lost", group: "Passing", sectionId: "lb-section-passing", hint: "Turnovers by type, for every player" },
  { title: "Shot-making added", group: "Shooting", sectionId: "lb-section-shooting", hint: "Points above or below what a player's shots were worth (xPTS)" },
  { title: "Misses out of bounds", group: "Shooting", sectionId: "lb-section-shooting", hint: "How many of each player's misses go out" },
  { title: "On their own or off a pass", group: "Passing", sectionId: "lb-section-passing", hint: "Self-creation: shots a player made for themselves against shots off a pass" },
  { title: "How hard they contest", group: "Defense", sectionId: "lb-section-defense", hint: "Contest level and defensive engagement, for every player" },
  { title: "Rebounds won", group: "Rebounding", sectionId: "lb-section-rebounding", hint: "Rebounds per chance, against an even share" },
  { title: "Who they played with and against", group: "Matchups", sectionId: "lb-section-matchups", hint: "Teammate context: how good their teammates and opponents were" },
  ...[...(TABLE_PANELS as { title: string; section: string }[]), ...(MOUNT_PANELS as { title: string; section: string }[])]
    .filter((p) => !LEADERBOARD_DROP.has(p.title) && !placeOf(p.title, LEADERBOARD_GROUPS)?.editorOnly)
    .map((p) => {
      const g = placeOf(p.title, LEADERBOARD_GROUPS)
      return { title: p.title, group: g ? `${sectionTitle(g.home)}, ${g.title}` : sectionTitle(p.section), sectionId: `lb-section-${g ? g.home : p.section}`, hint: HINTS[p.title]?.hint }
    }),
]

// The page's tabs, each holding the groups listed (in this order). Grouped by the question a panel answers (asked 2026-11-29), with
// newer cards beside the classic panels on the same topic rather than first. Models are for editors only.
const TABS: { key: string; title: string; groups: string[] }[] = [
  { key: "overview", title: "Overview", groups: [] },
  { key: "shooting", title: "Shooting", groups: ["shooting"] },
  { key: "passing", title: "Passing", groups: ["passing"] },
  { key: "defense", title: "Defense", groups: ["defense"] },
  { key: "rebounding", title: "Rebounding", groups: ["rebounding"] },
  { key: "winning", title: "Winning", groups: ["winning"] },
  { key: "matchups", title: "Matchups", groups: ["matchups"] },
  { key: "trends", title: "Trends", groups: ["comparison", "flow", "deep"] },
  { key: "history", title: "History", groups: ["media"] },
  { key: "style", title: "Models", groups: ["style"] },
]
const tabOf = (sectionId: string) => (sectionId.startsWith("lb-section-") ? (TABS.find((t) => t.groups.includes(sectionId.slice(11)))?.key ?? "overview") : null)

// A card below the first screen is built when it comes near the screen (or a jump chip asks for it), so opening the page only
// pays for what is in view. Until then it holds its place with an empty box named by `id`, which the jump chips can still find.
function Later({ id, children }: { id: string; children: ReactNode }) {
  const [show, setShow] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || show) return
    if (typeof IntersectionObserver === "undefined") return setShow(true)
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setShow(true), { rootMargin: "600px" })
    io.observe(el)
    return () => io.disconnect()
  }, [show])
  return show ? <>{children}</> : <div ref={ref} data-later={id} className="h-16 scroll-mt-28 rounded-xl border bg-card" />
}

export function LeaderboardPage({
  state,
  toggles,
  setToggles,
  onOpenPlayer,
}: {
  state: PooleanState
  toggles: Toggles
  setToggles: (t: Toggles) => void
  onOpenPlayer: (id: string) => void
}) {
  // The classic compute layer keeps its own copy of the state; refresh it before anything renders.
  syncLegacyFor(state, toggles)
  const version = useMemo(() => ({ state, toggles }), [state, toggles])
  const teasers = computeLeaderboardSectionTeasers() as Record<string, string>
  // Panels about how players are doing now follow the season start; league-wide ones get every game (see season.ts).
  const season = useMemo(() => seasonView(state, toggles.pastSeasons), [state, toggles.pastSeasons])
  const jumps = useMemo(() => { const out = new Set(waitingPanels()); return JUMP_ITEMS.filter((j) => !out.has(j.title)) }, [version]) // eslint-disable-line react-hooks/exhaustive-deps
  const readOnly = useReadOnly()
  const [tab, setTab] = useJumpTab("overview", tabOf)
  const tabs = TABS.filter((t) => !(readOnly && EDITOR_ONLY.has(t.key)))
  const groups = TABS.find((t) => t.key === tab)?.groups ?? []
  const group = (k: string) => {
    if (k === "flow") return <GameFlowCard key={k} state={season} onOpenPlayer={onOpenPlayer} />
    if (k === "deep") return <DeepDiveCard key={k} state={state} season={season} onOpenPlayer={onOpenPlayer} />
    return (
      <TabGroup key={k} id={`lb-section-${k}`} title={groups.length > 1 ? sectionTitle(k) : null} icon={sectionIcon(k)} teaser={k === "defense" ? DEFENSE_TEASER : (TEASERS[k] ?? teasers[k] ?? "")}>
        {k === "defense" && <DefenseLoadCard state={season} onOpenPlayer={onOpenPlayer} />}
        <LegacyPanels state={season} section={k} onOpenPlayer={onOpenPlayer} version={version} />
        {k === "shooting" && <ShotGridCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <DistanceGridCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ShotCurveCard state={season} />}
        {k === "shooting" && <SpotOwnersCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ShotSheetCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ShotMakingCard state={season} version={version} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <DirectionCard version={version} />}
        {k === "rebounding" && <BoardsCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "rebounding" && <SecondChancesCard state={season} version={version} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ShotVolumeCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <GuardedShootingCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ShotQualityCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ScoreSplitsCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <TripPaceCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ShotMixCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <HotColdCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <PointsRecipeCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <PointShareCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <ThreeWorth state={state} onOpenPlayer={onOpenPlayer} />}
        {k === "shooting" && <MissMapCard state={state} />}
        {k === "shooting" && <MissesOutCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "passing" && <PassingInsightCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "passing" && <TurnoverKindsCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "passing" && <SelfMadeCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "passing" && <PassingWebCard state={season} />}
        {k === "passing" && <PassMapCard state={season} />}
        {k === "passing" && <RoleMapCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "defense" && <ContestsCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "defense" && <DefenseMapCard state={season} />}
        {k === "defense" && <DistanceGridCard state={season} against onOpenPlayer={onOpenPlayer} />}
        {k === "defense" && <TakeawaysCard state={season} />}
        {k === "winning" && <PointsAddedCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "winning" && <WinChancePlaysCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "winning" && <NetRatingCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "winning" && <DecidedCard state={season} onOpenPlayer={onOpenPlayer} />}
        {k === "winning" && <OddsRaceCard state={state} onOpenPlayer={onOpenPlayer} />}
        {k === "winning" && <TripFlowCard state={season} />}
        {k === "winning" && <LeadTrackerCard state={season} />}
        {k === "winning" && <HeartbeatCard state={season} />}
        {k === "winning" && <ScoreMapCard state={state} />}
        {k === "winning" && <RidingOnCard state={season} />}
        {k === "matchups" && (
          <ViewTabs
            tabs={[
              { value: "even", label: "How even were the teams?", node: <EvenTeamsCard state={state} /> },
              { value: "schedule", label: "Strength of schedule", node: <ScheduleCard state={state} onOpenPlayer={onOpenPlayer} /> },
              { value: "company", label: "Played with and against", title: "Who they played with and against", node: <CompanyCard state={season} onOpenPlayer={onOpenPlayer} /> },
              { value: "trios", label: "Best trios", node: <TriosCard state={state} onOpenPlayer={onOpenPlayer} /> },
              { value: "lab", label: "Lineup lab", node: <LineupLabCard state={season} onOpenPlayer={onOpenPlayer} /> },
              { value: "partners", label: "Partner grid", node: <PartnerGridCard state={state} /> },
              { value: "beats", label: "Who beats whom", node: <BeatGridCard state={state} /> },
              { value: "style", label: "Style map", node: <StyleMapCard state={season} onOpenPlayer={onOpenPlayer} /> },
            ]}
          />
        )}
        {k === "comparison" && (
          <ViewTabs
            tabs={[
              { value: "form", label: "Form rating", node: <FormRatingCard state={season} onOpenPlayer={onOpenPlayer} /> },
              { value: "improving", label: "Who's improving", node: <ImprovingCard state={season} onOpenPlayer={onOpenPlayer} /> },
            ]}
          />
        )}
        {k === "comparison" && (
          <ViewTabs
            tabs={[
              { value: "tire", label: "Do players tire?", node: <FatigueCard state={state} onOpenPlayer={onOpenPlayer} /> },
              { value: "rust", label: "Ring rust", node: <RingRustCard state={state} onOpenPlayer={onOpenPlayer} /> },
              { value: "bounce", label: "Bounce-back", node: <BounceBackCard state={season} onOpenPlayer={onOpenPlayer} /> },
            ]}
          />
        )}
        {k === "comparison" && <GameDotsCard state={season} />}
        {k === "comparison" && <WeatherCard state={state} />}
        {k === "media" && <WinRaceCard state={state} />}
        {k === "media" && <ResultStripCard state={state} onOpenPlayer={onOpenPlayer} />}
        {k === "media" && <TurnoutCard state={state} onOpenPlayer={onOpenPlayer} />}
        {k === "media" && <RankRaceCard state={state} onOpenPlayer={onOpenPlayer} />}
        {k === "comparison" && <RuleChangeCard state={state} />}
        {k === "style" && <OddsScoreCard state={state} />}
        {k === "style" && <CalibrationCard state={state} />}
        {k === "style" && <FormVsReadCard state={state} />}
        {k === "style" && <PlayerSimCard state={state} />}
        {k === "style" && <StatSignalCard state={state} />}
      </TabGroup>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SeasonSwitch state={state} toggles={toggles} setToggles={setToggles} />
      <LeagueGlance state={state} onOpenPlayer={onOpenPlayer} />
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <PanelSearch items={jumps} placeholder="Jump to a panel, such as heatmap or turnovers (press /)" />
        </div>
        <StatLegend />
      </div>
      <PageTabs id="lb" label="Stats sections" tabs={tabs} value={tab} onChange={setTab}>
        {tab === "overview" ? (
          <>
            <RankBoardCard state={state} onOpenPlayer={onOpenPlayer} />
            {/* The full table first and the Two-Way ranking as its second view (asked 2026-11-29: the basic numbers before the newer
                ones); Jump to a panel still finds both. Every newer model lives in the tab for its topic, not here. */}
            <div id="lb-ranking" className="scroll-mt-28">
              <span id="lb-rates" className="block scroll-mt-28" />
              <PanelGroup
                title="Rankings"
                section="overview"
                frame="flat"
                tabs={[
                  { title: "Season Rates (Individual)", label: "Full stat table", node: () => <SeasonRates state={state} toggles={toggles} setToggles={setToggles} onOpenPlayer={onOpenPlayer} /> },
                  { title: "Two-Way Ranking", label: "Two-Way ranking", node: () => <LaneBars onOpenPlayer={onOpenPlayer} /> },
                ]}
              />
            </div>
            <RankLadderCard state={state} onOpenPlayer={onOpenPlayer} />
            <Later id="lb-reads">
              <AdvancedReads state={season} all={state} onOpenPlayer={onOpenPlayer} />
            </Later>
          </>
        ) : (
          groups.map(group)
        )}
      </PageTabs>
    </div>
  )
}
