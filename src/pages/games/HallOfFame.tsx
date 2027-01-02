import { Crown } from "lucide-react"
import { champions } from "@/lib/seasonTeams"
import { TeamChip } from "@/components/TeamChip"
import { DramaList } from "@/components/Drama"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { PlayerAvatar } from "@/components/PlayerAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay } from "@/lib/format"
import { bestGames, careerTable, longestStreaks, oldGames } from "@/lib/hallOfFame"
import { pastSeasonAwards } from "@/lib/pastAwards"
import { playerName } from "@/lib/players"
import { poolNameOf } from "@/lib/real"
import { joinNames, tiedRanks } from "@/lib/format"
import { RECORD_KEYS, RECORD_LABEL, holders, recordBook } from "@/lib/records"
import { rivalries } from "@/lib/rivalries"
import { getClient } from "@/lib/cloud"
import { challengeRecords, type Challenge } from "@/lib/challengeCore"
import { loadChallenges } from "@/lib/challenges"
import { pastSeasons, type PastSeason } from "@/lib/predictions"
import { loadAllPredictions } from "@/lib/predictionsCloud"
import type { PooleanState } from "@/lib/types"
import { reviewTally } from "@/lib/reviews"
import shares from "@/data/clip-shares.json"
import { loadPoty, potyWinners } from "@/lib/playOfYear"
import { awardDef, finished, loadCounts, pairOf, runoff, teamsOf } from "@/lib/awardVote"

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

function Board({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5 text-sm">
        {hint && <p className="mb-1 text-xs text-muted-foreground">{hint}</p>}
        {children}
      </CardContent>
    </Card>
  )
}

// One ranked row: place, avatar and name, and the value.
function Row({ i, rank, state, id, value, sub, onOpenPlayer }: { i: number; rank?: string; state: PooleanState; id: string; value: string; sub?: string; onOpenPlayer: (id: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-6 tabular-nums text-muted-foreground">{rank ?? i + 1}</span>
      <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline" onClick={() => onOpenPlayer(id)}>
        <PlayerAvatar id={id} name={playerName(state, id)} size="sm" />
        <span className="truncate font-medium">{playerName(state, id)}</span>
        {sub && <span className="truncate text-xs text-muted-foreground">{sub}</span>}
      </button>
      <span className="font-display font-bold tabular-nums">{value}</span>
    </div>
  )
}

// Replay reviews: how often a call is overturned, and who flags (and turns out right) most. Shows once anything has been flagged.
function ReplayBoard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const t = reviewTally(state.games)
  if (t.flagged === 0) return null
  return (
    <Board title="Replay review" hint={`${t.flagged} moment${t.flagged === 1 ? "" : "s"} flagged with Review that. ${t.settled ? `Of the ${t.settled} called, ${t.overturned} ${t.overturned === 1 ? "was" : "were"} overturned (${Math.round((t.overturned / t.settled) * 100)}%).` : "None called yet."}`}>
      {t.players.length === 0 && <p className="text-muted-foreground">Nobody has put their name to a review yet.</p>}
      {t.players.map((p, i) => (
        <Row key={p.id} i={i} state={state} id={p.id} value={`${p.overturned}-${p.stood}`} sub={`${p.flagged} flagged`} onOpenPlayer={onOpenPlayer} />
      ))}
      {t.players.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Overturned and stood, of the reviews each person flagged.</p>}
    </Board>
  )
}

// Challenges between players (challengeCore.ts): who wins them. Shows once a summer's have finished.
function ChallengeBoard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const [all, setAll] = useState<Challenge[]>([])
  useEffect(() => {
    const client = getClient()
    let on = true
    if (client) void loadChallenges(client).then((x) => on && x && setAll(x))
    return () => void (on = false)
  }, [])
  const rows = useMemo(() => challengeRecords(state, all), [state, all])
  if (!rows.length) return null
  const ranks = tiedRanks(rows.map((r) => r.won - r.lost))
  return (
    <Board title="Challenge record" hint="Challenges between two players, won and lost. Each summer's finish on October 1. One called off counts for nobody.">
      {rows.map((r, i) => (
        <Row key={r.id} i={i} rank={ranks[i]} state={state} id={r.id} value={`${r.won}-${r.lost}`} sub={r.even ? `${r.even} finished even` : ""} onOpenPlayer={onOpenPlayer} />
      ))}
    </Board>
  )
}

// Everything all-time: career leaders, the best single games, records, streaks, rivalries and past MVPs.
export function HallOfFame({ state, onBack, onOpenPlayer, onOpenGame }: { state: PooleanState; onBack: () => void; onOpenPlayer: (id: string) => void; onOpenGame: (id: string) => void }) {
  const data = useMemo(
    () => ({
      career: careerTable(state, Infinity),
      bestPts: bestGames(state, "pts"),
      bestTw: bestGames(state, "twoWay"),
      book: recordBook(state),
      streaks: longestStreaks(state),
      rivals: rivalries(state, 5, oldGames()),
      teams: champions(state),
    }),
    [state],
  )
  // Past seasons' preseason picks, scored on how each season went. Needs the shared data; quietly empty without it.
  const [called, setCalled] = useState<PastSeason[]>([])
  useEffect(() => {
    const client = getClient()
    if (client) void loadAllPredictions(client).then((all) => setCalled(pastSeasons(state, all)))
  }, [state])
  // Play of the Year winners, from the votes.
  const [poty, setPoty] = useState<{ label: string; id: string }[]>([])
  useEffect(() => {
    const client = getClient()
    if (client && (state.playOfYear ?? []).length) void loadPoty(client).then((v) => setPoty(potyWinners(state, v)))
  }, [state])
  // The players' own award votes, for every ballot whose awards are all out.
  const past = useMemo(() => pastSeasonAwards().map((p) => ({ label: `${p.season}, in Poolean`, rows: p.awards.map((a) => ({ award: a.label, ids: a.winners })) })), [])
  const [voted, setVoted] = useState<{ label: string; rows: { award: string; ids: string[] }[] }[]>([])
  useEffect(() => {
    const client = getClient()
    const done = (state.awardBallots ?? []).filter(finished)
    if (!client || !done.length) return
    void Promise.all(done.map((b) => loadCounts(client, b.id).then((c) => ({ label: b.label, rows: [...b.awards].reverse().flatMap((a) => {
            const ballots = c.picks[a] ?? []
            if (awardDef(a)?.kind === "teams") {
              const t = teamsOf(ballots)
              return [{ award: "First Team", ids: t.first }, { award: "Second Team", ids: t.second }]
            }
            // A duo's winner is a pair; a tie lists every tied pair's players.
            return [{ award: awardDef(a)?.label ?? a, ids: runoff(ballots).winners.flatMap(pairOf) }]
          }) })))).then((v) => setVoted(v.reverse()))
  }, [state])
  return (
    <div className="anim-page flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>
          &larr; Back to Games
        </Button>
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Crown aria-hidden className="size-5 text-gold" /> Hall of fame
        </h2>
      </div>

      {data.teams.length > 0 && (
        <Board title="Season team champions" hint="Each finished season's champion: the finals winner, or the top of the standings when no finals were played.">
          {data.teams.map((c) => (
            <div key={c.set.id} className="flex flex-col gap-0.5 border-t pt-1.5 first:border-t-0 first:pt-0">
              <span className="text-xs text-muted-foreground">
                {c.set.label ?? `Season from ${formatDateDisplay(c.set.from)}`}
              </span>
              <span>
                <TeamChip team={c.line.team} />
                <span className="text-muted-foreground">{c.finals ? " won the finals: " : ` ${c.line.score.toFixed(2)} a game: `}</span>
                {c.line.team.members.map((m) => poolNameOf(state, m)).join(", ")}
              </span>
            </div>
          ))}
        </Board>
      )}

      {voted.length + past.length > 0 && (
        <Board title="Voted by the players" hint="Each season's awards, voted on by the players themselves. Summer 2026 was voted in Adam's Poolean app.">
          {[...voted, ...past].map((v) => (
            <div key={v.label} className="flex flex-col gap-0.5 border-t pt-1.5 first:border-t-0 first:pt-0">
              <span className="text-xs text-muted-foreground">{v.label}</span>
              {v.rows.map((r) => (
                <div key={r.award} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{r.award}</span>
                  <span className="font-semibold">{r.ids.length ? r.ids.map((id) => poolNameOf(state, id)).join(r.ids.length > 2 ? ", " : " and ") : "No votes"}</span>
                </div>
              ))}
            </div>
          ))}
        </Board>
      )}

      {poty.length > 0 && (
        <Board title="Play of the Year" hint="Each bracket's winner, voted on from everyone's phones.">
          {poty.map((w) => (
            <div key={w.label} className="flex flex-col gap-0.5 border-t pt-1.5 first:border-t-0 first:pt-0">
              <span className="text-xs text-muted-foreground">{w.label}</span>
              <a href={`#/games/clip/${w.id}`} className="hover:underline">
                {(shares as Record<string, { title?: string }>)[w.id]?.title ?? "A play"}
              </a>
            </div>
          ))}
        </Board>
      )}

      {called.length > 0 && (
        <Board title="Called it" hint="Each season's best predictions.">
          {called.map((c) => (
            <div key={c.season} className="flex flex-col gap-0.5 border-t pt-1.5 first:border-t-0 first:pt-0">
              <span className="text-xs text-muted-foreground">Season starting {formatDateDisplay(c.season)}</span>
              {c.picks && (
                <span>
                  Best predictions: <span className="font-semibold">{playerName(state, c.picks.voter)}</span>, {c.picks.points} points
                </span>
              )}
            </div>
          ))}
        </Board>
      )}

      <Board title="Careers" hint="Most games first. Games and wins count every result, including games from the old site. Points and two-way only exist for games played in the app.">
        <div className="grid grid-cols-[1fr_repeat(4,2.75rem)] items-center gap-x-2 gap-y-1.5">
          <span />
          {["GP", "W", "PTS", "2W"].map((h) => (
            <span key={h} className="text-right text-xs text-muted-foreground">
              {h}
            </span>
          ))}
          {data.career.map((c) => (
            <div key={c.id} className="contents">
              <button type="button" className="flex min-w-0 items-center gap-2 text-left hover:underline" onClick={() => onOpenPlayer(c.id)}>
                <PlayerAvatar id={c.id} name={playerName(state, c.id)} size="sm" />
                <span className="truncate font-medium">{playerName(state, c.id)}</span>
              </button>
              <span className="text-right tabular-nums">{c.gp}</span>
              <span className="text-right tabular-nums">{c.w}</span>
              <span className="text-right tabular-nums">{c.hasPts ? c.pts : "-"}</span>
              <span className="text-right tabular-nums">{c.hasTwoWay ? c.twoWay.toFixed(1) : "-"}</span>
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">GP games, W wins, PTS points, 2W two-way total (box-scored games only).</p>
      </Board>

      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { title: "Best scoring games", rows: data.bestPts, unit: "pts" },
          { title: "Best two-way games", rows: data.bestTw, unit: "two-way" },
        ].map((b) => (
          <Board key={b.title} title={b.title}>
            {b.rows.map((g, i) => (
              <div key={`${g.gameId}-${g.id}`} className="flex items-center gap-2">
                <span className="w-6 tabular-nums text-muted-foreground">{tiedRanks(b.rows.map((x) => x.value))[i]}</span>
                <button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:underline" onClick={() => onOpenGame(g.gameId)}>
                  {playerName(state, g.id)} <span className="text-xs font-normal text-muted-foreground">{formatDateDisplay(g.date)}</span>
                </button>
                <span className="font-display font-bold tabular-nums">
                  {fmt(g.value)} <span className="text-xs font-normal text-muted-foreground">{b.unit}</span>
                </span>
              </div>
            ))}
          </Board>
        ))}
      </div>

      <Board title="All-time records" hint="The most anyone has done in a single game.">
        {RECORD_KEYS.filter((k) => data.book[k]).map((k) => {
          const r = data.book[k]!
          return (
            <div key={k} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{RECORD_LABEL[k]}</span>
              <button type="button" className="min-w-0 flex-1 truncate text-right font-medium hover:underline" onClick={() => onOpenGame(r.gameId)}>
                {joinNames(holders(r).map((id) => playerName(state, id)))} <span className="text-xs font-normal text-muted-foreground">{r.tied.length > 0 ? "tied, first set " : ""}{formatDateDisplay(r.date)}</span>
              </button>
              <span className="w-12 text-right font-display font-bold tabular-nums">{fmt(r.value)}</span>
            </div>
          )
        })}
      </Board>

      <Board title="Most dramatic games" hint="Games worth rewatching: how far the win chance moved in all, basket by basket. Filmed and live-scored games.">
        <DramaList state={state} onOpenGame={onOpenGame} names={(g) => `${g.teamA.map((id) => poolNameOf(state, id)).join(", ")} against ${g.teamB.map((id) => poolNameOf(state, id)).join(", ")}`} />
      </Board>

      <ReplayBoard state={state} onOpenPlayer={onOpenPlayer} />
      <ChallengeBoard state={state} onOpenPlayer={onOpenPlayer} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Board title="Longest win streaks" hint="Every result, including the old site's games that were never filmed.">
          {data.streaks.map((s, i) => (
            <Row key={s.id} i={i} rank={tiedRanks(data.streaks.map((x) => x.n))[i]} state={state} id={s.id} value={String(s.n)} sub={`ended ${formatDateDisplay(s.end)}`} onOpenPlayer={onOpenPlayer} />
          ))}
        </Board>
        <Board title="Biggest rivalries" hint="Every result, including games from the old site.">
          {data.rivals.length === 0 && <p className="text-muted-foreground">Pairs need 4 meetings to count.</p>}
          {data.rivals.map((r) => (
            <div key={r.a + r.b} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                {playerName(state, r.a)} <span className="text-muted-foreground">v</span> {playerName(state, r.b)}
              </span>
              <span className="font-display font-bold tabular-nums">
                {r.aWins}-{r.bWins}
              </span>
            </div>
          ))}
        </Board>
      </div>
    </div>
  )
}
