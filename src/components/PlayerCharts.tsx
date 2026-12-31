import { useMemo, useState, type ReactNode } from "react"
import { ClipTile } from "@/components/ClipTile"
import { DefenseLoadCard } from "@/components/DefenseLoad"
import { Dumbbell } from "@/components/Dumbbell"
import { Hint } from "@/components/Hint"
import { BLUE, ContestsCard, GREY, GOLD, Key, Lines, mix, pct, SelfMadeCard, ShotMakingCard, splitBar } from "@/components/TableCharts"
import { gameClips, type Clip } from "@/lib/clips"
import { formatDateDisplay, signed } from "@/lib/format"
import { labelSpots } from "@/lib/labelSpots"
import {
  computeContestLevelFgSplit, computeLeagueZonePointsPerAttempt, computePlayerRealSeasons, computeRealContestedDefense, computeRealPlaymakingVolume, computeShootingByDirection,
  computeWeightedPassQuality, directionLabel, ordinal, turnoverTypeDetailForGame,
} from "@/lib/legacy-core"
import { faced, gameLog, ownHeaves, pairs, setUpBy, shotKinds, THIN_KIND, THIN_PAIR, type LogRow } from "@/lib/playerCharts"
import { playerName } from "@/lib/players"
import { forPlayer } from "@/lib/pronouns"
import { KIND_LABEL } from "@/lib/shotMix"
import { formatAstTov, trueShootingPct } from "@/lib/stats"
import { contests, selfMade, shotMaking, ticksIn } from "@/lib/tableCharts"
import type { PooleanState } from "@/lib/types"
import { cn } from "@/lib/utils"

// The Player page's classic tables, drawn (src/lib/playerCharts.ts, asked 2026-12-31). Each takes the place of an old panel inside its tab
// (`DRAWN`, keyed by the old panel's title, so the tabs, search and jump work as before).

export interface DrawnProps { state: PooleanState; pid: string; version: unknown; onOpenPlayer?: (id: string) => void }

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>
const times = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const whole = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const MADE = [{ label: "Went in", fill: BLUE }, { label: "Missed", fill: GREY }]

// Makes and misses as one bar, as long as the number of shots.
const shotBar = (made: number, shots: number, most: number) => (
  <span className="block" style={{ width: `${Math.max(6, (shots / most) * 100)}%` }}>{splitBar({ parts: [made, shots - made] }, MADE.map((m) => m.fill))}</span>
)

function ShotKinds({ state, pid }: DrawnProps) {
  const rows = useMemo(() => shotKinds(state, pid), [state, pid])
  if (!rows.length) return <Empty>No filmed shots under these Filters yet.</Empty>
  const most = Math.max(...rows.map((r) => r.shots))
  return (
    <>
      <Hint text={`A longer bar is a kind of shot taken more, and the number is points a shot, with the league's on the same kind under it. Italics are under ${THIN_KIND} shots. Tap a bar for the exact numbers and the film.`} />
      <Key parts={MADE} />
      <Lines state={state} wide rows={rows.map((r) => ({
        key: r.kind, name: KIND_LABEL[r.kind], thin: r.shots < THIN_KIND, plays: r.plays, bar: shotBar(r.made, r.shots, most), value: (r.points / r.shots).toFixed(2), under: r.league === null ? "" : `league ${r.league.toFixed(2)}`,
        detail: forPlayer(pid, `${r.made} of ${r.shots} went in for ${times(r.points, "point")}. That is ${pct(r.share)} of their shots.`),
      }))} />
    </>
  )
}

function OwnShots({ state, pid, onOpenPlayer }: DrawnProps) {
  const h = useMemo(() => ownHeaves(state, pid), [state, pid])
  const listed = useMemo(() => selfMade(state).some((r) => r.id === pid), [state, pid])
  return (
    <>
      {!listed ? <Empty>{playerName(state, pid)} has nothing here under these Filters yet.</Empty> : h.own > 0 && <p className="text-sm">{h.heaves ? `${h.heaves} of the ${times(h.own, "shot")} ${playerName(state, pid)} made for ${forPlayer(pid, "themselves")} ${h.heaves === 1 ? "was a deep heave" : "were deep heaves"}.` : `None of the ${times(h.own, "shot")} ${playerName(state, pid)} made for ${forPlayer(pid, "themselves")} were deep heaves.`}</p>}
      <SelfMadeCard bare state={state} highlight={pid} onOpenPlayer={onOpenPlayer} />
    </>
  )
}

const FACED_KEY = [{ label: "Heavy", fill: BLUE }, { label: "Medium", fill: mix(65) }, { label: "Light", fill: mix(30) }, { label: "Beat the defender", fill: GOLD }, { label: "Nobody there", fill: GREY }]
function HardShots({ state, pid, version, onOpenPlayer }: DrawnProps) {
  const rows = useMemo(() => [pid, null].map((id) => ({ id, parts: faced(state, id) })), [state, pid])
  const listed = useMemo(() => shotMaking(state).some((r) => r.id === pid), [state, pid, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = playerName(state, pid)
  const sum = (p: number[]) => p.reduce((a, b) => a + b, 0)
  if (!sum(rows[0].parts)) return <Empty>No shots with a contest logged under these Filters yet.</Empty>
  return (
    <>
      <p className="text-sm font-semibold">How hard {forPlayer(pid, "their")} shots were guarded</p>
      <Key parts={FACED_KEY} />
      <Lines state={state} rows={rows.map(({ id, parts }) => {
        const n = sum(parts)
        const hard = parts[0] + parts[1]
        return {
          key: id ?? "league", name: id ? name : "League", fixed: true, mine: !!id, plays: [], bar: splitBar({ parts }, FACED_KEY.map((k) => k.fill)), value: pct(hard / n), under: `${hard} of ${n}`,
          detail: `${hard} of ${n} shots had a medium or heavy contest. ${FACED_KEY.map((k, i) => `${k.label} ${parts[i]}`).join(", ")}.`,
        }
      })} />
      <p className="pt-2 text-sm font-semibold">Did {forPlayer(pid, "they")} beat that?</p>
      {!listed && <Empty>{name} has too few shots to say under these Filters.</Empty>}
      <ShotMakingCard bare state={state} version={version} highlight={pid} onOpenPlayer={onOpenPlayer} />
    </>
  )
}

interface End { fga: number; fgPct: number | null; tsPct: number | null }
function Ends({ pid, version }: DrawnProps) {
  const { left, right } = useMemo(() => computeShootingByDirection(pid) as unknown as { left: End | null; right: End | null }, [pid, version]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!left && !right) return <Empty>Too few shots toward either end under these Filters: it takes 5.</Empty>
  const word = directionLabel as unknown as (d: string) => string
  const [l, r] = [word("left").toLowerCase(), word("right").toLowerCase()]
  const row = (name: string, a: number | null | undefined, b: number | null | undefined, note: string) => ({
    id: null, name, from: a == null ? null : a / 100, to: b == null ? null : b / 100, note, label: `${name}: ${a == null ? "too few" : `${a}%`} toward the ${l}, ${b == null ? "too few" : `${b}%`} toward the ${r}`,
  })
  return (
    <>
      <Hint text="Shooting toward each end of the pool, to see whether the sun costs shots. It takes 5 shots toward an end." />
      <Dumbbell kind="pct" unit="" last="Gap" from={`Toward the ${l}`} to={`Toward the ${r}`} rows={[
        row("Shots", left?.fgPct, right?.fgPct, `Shots that go in: ${left?.fga ?? "under 5"} and ${right?.fga ?? "under 5"} taken`),
        row("TS%", left?.tsPct, right?.tsPct, "True shooting, which counts a 3 for more"),
      ]} />
    </>
  )
}

const W = 380
const H = 280
const L = 36
const B = 34
const T = 14
const R = 14
function PassLooks({ state, pid, version, onOpenPlayer }: DrawnProps) {
  const rows = useMemo(() => {
    const zone = computeLeagueZonePointsPerAttempt()
    return state.players.flatMap((p) => {
      const v = computeRealPlaymakingVolume(p.id) as { shotsCreated: number; pointsGenerated: number; shotsCreatedPer25: number } | null
      const q = computeWeightedPassQuality(p.id, zone) as { avgQuality: number } | null
      return v && q ? [{ id: p.id, many: v.shotsCreatedPer25, good: q.avgQuality, shots: v.shotsCreated, points: v.pointsGenerated }] : []
    }).sort((a, b) => b.many - a.many)
  }, [state, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = (id: string) => playerName(state, id)
  const me = rows.find((r) => r.id === pid)
  if (rows.length < 3) return <Empty>Too few passes on film yet.</Empty>
  const maxX = Math.max(...rows.map((r) => r.many)) * 1.15
  const [lo, hi] = [Math.min(...rows.map((r) => r.good)), Math.max(...rows.map((r) => r.good))]
  const pad = Math.max(0.05, (hi - lo) * 0.18)
  const x = (v: number) => L + (v / maxX) * (W - L - R)
  const y = (v: number) => T + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - T - B)
  const mid = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 }
  const [mx, my] = [mid(rows.map((r) => r.many)), mid(rows.map((r) => r.good))]
  const spots = labelSpots(rows.map((r) => ({ x: x(r.many), y: y(r.good), r: 6, text: name(r.id) })), W - R, H - B, 12)
  const word = "fill-muted-foreground"
  const tenths = [...new Set([lo, (lo + hi) / 2, hi].map((v) => Math.round(v * 10) / 10))]
  return (
    <>
      <Hint text="Shots a player's passes set up in a normal-length game across, made or missed, and how good those looks were up: what a shot from that spot is usually worth, more when it was open. The dashed lines are the middle player each way." />
      {me ? <p className="text-sm">{name(pid)}'s passes set up {times(me.shots, "shot")}, {me.many.toFixed(1)} a game, and they scored {times(me.points, "point")}.</p> : <Empty>{name(pid)} has set up too few shots to place under these Filters.</Empty>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-lg" aria-label={`Shots set up a game, and how good the looks were. ${rows.map((r) => `${name(r.id)} ${r.many.toFixed(1)} and ${r.good.toFixed(2)}`).join(", ")}.`}>
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke="var(--border)" />
        <line x1={x(mx)} x2={x(mx)} y1={T} y2={H - B} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
        <line x1={L} x2={W - R} y1={y(my)} y2={y(my)} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
        <text x={W - R - 5} y={T + 13} fontSize={11} textAnchor="end" className={word}>Many, good looks</text>
        <text x={L + 5} y={H - B - 6} fontSize={11} className={word}>Few, tough looks</text>
        <text x={(L + W - R) / 2} y={H - 4} fontSize={11} textAnchor="middle" className={word}>Shots set up a game</text>
        <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11} textAnchor="middle" className={word}>How good the looks were</text>
        {ticksIn(0, maxX).map((v) => <text key={v} x={x(v)} y={H - B + 13} fontSize={10} textAnchor="middle" className={word}>{v}</text>)}
        {tenths.map((v) => <text key={v} x={L - 4} y={y(v)} dy="0.35em" fontSize={10} textAnchor="end" className={word}>{v.toFixed(1)}</text>)}
        {rows.map((r, i) => (
          <g key={r.id} onClick={() => onOpenPlayer?.(r.id)} style={{ cursor: onOpenPlayer ? "pointer" : undefined }}>
            <circle cx={x(r.many)} cy={y(r.good)} r={6} fill={r.id === pid ? GOLD : BLUE} />
            <text x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={12} fontWeight={600} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{name(r.id)}</text>
          </g>
        ))}
      </svg>
    </>
  )
}

function SetUpBy({ state, pid, onOpenPlayer }: DrawnProps) {
  const s = useMemo(() => setUpBy(state, pid), [state, pid])
  if (!s) return <Empty>No makes on film under these Filters yet.</Empty>
  const most = Math.max(...s.rows.map((r) => r.makes))
  const name = playerName(state, pid)
  return (
    <>
      <p className="text-sm"><b>{pct(s.share)}</b> of {name}'s {times(s.makes, "make")} came off a pass. The league: {pct(s.league)}.</p>
      <Lines state={state} onOpenPlayer={onOpenPlayer} rows={s.rows.map((r) => ({
        key: r.id ?? "own", name: r.id ? playerName(state, r.id) : "No pass", player: r.id ?? undefined, plays: r.plays, value: String(r.makes), under: pct(r.makes / s.makes),
        bar: <span className="block h-5 rounded-sm" style={{ width: `${(r.makes / most) * 100}%`, background: r.id ? BLUE : GREY }} />,
        detail: r.id ? `${playerName(state, r.id)} set up ${r.makes} of ${name}'s ${times(s.makes, "make")}.` : `${r.makes} of ${name}'s ${times(s.makes, "make")} came without a pass.`,
      }))} />
    </>
  )
}

function Load({ state, pid, onOpenPlayer }: DrawnProps) {
  return <DefenseLoadCard bare state={state} highlight={pid} onOpenPlayer={onOpenPlayer} />
}

function Contests({ state, pid, version, onOpenPlayer }: DrawnProps) {
  const listed = useMemo(() => contests(state).some((r) => r.id === pid), [state, pid])
  const held = useMemo(() => {
    const mine = computeRealContestedDefense(pid) as { fgPct: number } | null
    const all = computeContestLevelFgSplit() as unknown as Record<"medium" | "heavy", { m: number; a: number }>
    const a = all.medium.a + all.heavy.a
    return mine && a ? { mine: mine.fgPct, league: Math.round(((all.medium.m + all.heavy.m) / a) * 100) } : null
  }, [pid, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = playerName(state, pid)
  return (
    <>
      {held ? <p className="text-sm">Shots {name} contested at medium or heavy went in {held.mine}% of the time. The league: {held.league}%.</p> : !listed && <Empty>{name} has no contests logged under these Filters yet.</Empty>}
      <ContestsCard bare state={state} highlight={pid} onOpenPlayer={onOpenPlayer} />
    </>
  )
}

function Versus({ state, pid, onOpenPlayer, side }: DrawnProps & { side: "scorer" | "defender" }) {
  const rows = useMemo(() => pairs(state, pid, side), [state, pid, side])
  if (!rows.length) return <Empty>No shots with a defender tagged under these Filters yet.</Empty>
  const most = Math.max(...rows.map((r) => r.shots))
  const name = playerName(state, pid)
  return (
    <>
      <Hint text={`${side === "scorer" ? `${name}'s shots by who was guarding them` : `Shots ${name} guarded, by who took them`}. A longer bar is more shots, and the number is how often they went in. Italics are under ${THIN_PAIR} shots. Tap a bar for the film.`} />
      <Key parts={MADE} />
      <Lines state={state} onOpenPlayer={onOpenPlayer} rows={rows.map((r) => ({
        key: r.id ?? "none", name: r.id ? playerName(state, r.id) : "Nobody", player: r.id ?? undefined, thin: r.shots < THIN_PAIR, plays: r.plays, bar: shotBar(r.made, r.shots, most), value: pct(r.made / r.shots), under: `${r.made} of ${r.shots}`,
        detail: `${side === "scorer" ? `${name} made ${r.made} of ${r.shots} ${r.id ? `on ${playerName(state, r.id)}` : "with nobody on the shot"}` : `${playerName(state, r.id!)} made ${r.made} of ${r.shots} on ${name}`}, ${times(r.points, "point")}.`,
      }))} />
    </>
  )
}

interface OldSeason { year: string; card: { w: number; l: number; winPct: number; powerPct: number; crowns: number; bestRank: number | null }; wins: { label: string }[] }
function OldSeasons({ pid }: DrawnProps) {
  const rows = useMemo(() => [...(computePlayerRealSeasons(pid) as unknown as OldSeason[])].reverse(), [pid])
  if (!rows.length) return <Empty>No seasons from the old site yet.</Empty>
  const nth = ordinal as unknown as (n: number) => string
  return (
    <>
      <Key parts={[{ label: "Won", fill: BLUE }, { label: "Lost", fill: GREY }]} />
      <ul className="flex flex-col divide-y text-sm">
        {rows.map((r) => (
          <li key={r.year} className="flex flex-col gap-1 py-2">
            <div className="flex min-h-11 items-center gap-2">
              <span className="w-16 shrink-0 font-medium">{r.year}</span>
              <span role="img" aria-label={`${r.card.w} won, ${r.card.l} lost`} className="flex-1">{splitBar({ parts: [r.card.w, r.card.l] }, [BLUE, GREY])}</span>
              <span className="w-20 shrink-0 text-right tabular-nums"><span className="block font-semibold">{Math.round(r.card.winPct)}%</span><span className="block text-xs text-muted-foreground">{r.card.w}-{r.card.l}</span></span>
            </div>
            <p className="text-muted-foreground">
              Power ranking average {Math.round(r.card.powerPct)}%{r.card.bestRank ? `, best night ${nth(r.card.bestRank)}` : ""}{r.card.crowns ? `, ranked first ${r.card.crowns === 1 ? "once" : `${r.card.crowns} times`}` : ""}.
              {r.wins.length > 0 && <> Won {r.wins.map((w) => w.label).join(", ")}.</>}
            </p>
          </li>
        ))}
      </ul>
    </>
  )
}

const RESULT = { W: "Won", L: "Lost", T: "Tied" }
const openGame = (id: string) => window.dispatchEvent(new CustomEvent("legacy-open-game", { detail: id }))
// Everything the old table's columns said about one game.
function Line({ r, pid }: { r: LogRow; pid: string }) {
  const { stats: s, shooting: h, defense: d } = r
  const of = (m: number, a: number) => (a ? `${m} of ${a}` : "None")
  const ts = trueShootingPct(s.pts, h.fga, h.fta)
  const kinds = turnoverTypeDetailForGame(r.game, pid) as string
  const cells: [string, string][] = [
    ["Shots", of(h.fgm, h.fga)], ["3s", of(h.tpm, h.tpa)], ["Free throws", of(h.ftm, h.fta)], ["True shooting", ts === null ? "None" : `${ts}%`], ["Effective FG", h.fga ? `${Math.round(((h.fgm + 0.5 * h.tpm) / h.fga) * 100)}%` : "None"],
    ["Rebounds", `${s.oreb + s.dreb} (${s.oreb} off.)`], ["Assists", String(s.ast)], ["Turnovers", String(s.tov)], ["Assists per turnover", s.tov ? formatAstTov(s.ast, s.tov) : "No turnovers"], ["Steals", String(s.stl)], ["Blocks", String(s.blk)], ["Fouls", String(s.pf)],
    ["Points allowed", whole(d.ptsAllowed)], ["Scored on", whole(d.timesBeaten)], ["Stops", whole(d.stops - (d.beatMisses || 0))], ["Offense", signed(r.offense)], ["Two-Way", signed(r.twoWay)],
  ]
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        {cells.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
      </dl>
      {s.tov > 0 && /[a-z]/i.test(kinds) && <p className="text-muted-foreground">Turnovers: {kinds}</p>}
    </>
  )
}

function GameLog({ state, pid }: DrawnProps) {
  const [open, setOpen] = useState<string | null>(null)
  const [best, setBest] = useState(false)
  const [all, setAll] = useState(false)
  const log = useMemo(() => gameLog(state, pid), [state, pid])
  if (!log.length) return <Empty>No games here yet.</Empty>
  const rows = best ? [...log].sort((a, b) => Number(b.filmed) - Number(a.filmed) || b.twoWay - a.twoWay) : log
  const wide = Math.max(1, ...log.filter((r) => r.filmed).map((r) => Math.abs(r.twoWay)))
  const shown = all ? rows : rows.slice(0, 10)
  const chip = (on: boolean) => cn("min-h-11 rounded-md border px-3 text-xs", on ? "border-foreground font-semibold" : "border-border text-muted-foreground")
  return (
    <div className="flex flex-col gap-3 text-sm">
      <Hint text="The bar is Two-Way, offense and defense in one number: right of the line helped, left of it cost. Tap a game for the full line." />
      <div className="flex gap-1.5">
        <button type="button" aria-pressed={!best} onClick={() => setBest(false)} className={chip(!best)}>Newest first</button>
        <button type="button" aria-pressed={best} onClick={() => setBest(true)} className={chip(best)}>Best first</button>
      </div>
      <ul className="flex flex-col divide-y">
        {shown.map((r) => {
          const on = open === r.game.id
          const day = formatDateDisplay(r.game.date).replace(/^\w+, /, "")
          const v = r.twoWay
          const note = [r.tag === "best" ? "Best game" : r.tag === "rough" ? "Rough one" : "", r.game.stoppedEarly ? "Stopped early" : ""].filter(Boolean).join(", ")
          const said = `${day}, ${r.result ? RESULT[r.result].toLowerCase() : "no result"}, ${times(r.stats.pts, "point")}${r.filmed ? `, Two-Way ${signed(v)}` : ", not filmed"}${note ? `, ${note.toLowerCase()}` : ""}`
          return (
            <li key={r.game.id}>
              <button type="button" aria-expanded={on} aria-label={said} onClick={() => setOpen(on ? null : r.game.id)} className={cn("flex min-h-12 w-full items-center gap-2 px-1 py-1 text-left", on && "rounded-md bg-muted/60")}>
                <span className="w-24 shrink-0 leading-tight">
                  <span className="block font-medium">{day}</span>
                  <span className={cn("block text-xs", r.result === "W" ? "font-semibold text-pos" : "text-muted-foreground")}>{r.result ? RESULT[r.result] : "No result"}{note && <span className="block font-normal text-muted-foreground">{note}</span>}</span>
                </span>
                <span aria-hidden className="relative block h-5 flex-1">
                  <span className="absolute -inset-y-1 left-1/2 w-px bg-muted-foreground" />
                  {r.filmed && <span className="absolute inset-y-0 rounded-sm" style={{ width: `${(Math.abs(v) / wide) * 50}%`, background: v >= 0 ? BLUE : GOLD, ...(v >= 0 ? { left: "50%" } : { right: "50%" }) }} />}
                </span>
                <span className="w-20 shrink-0 text-right tabular-nums">
                  <span className="block font-semibold">{times(r.stats.pts, "point")}</span>
                  <span className="block text-xs text-muted-foreground">{r.filmed ? signed(v) : "not filmed"}</span>
                </span>
              </button>
              {on && (
                <div className="my-1 flex flex-col gap-2 border-l-2 border-primary py-1 pl-3">
                  {r.load && <p>{r.load.charAt(0).toUpperCase() + r.load.slice(1)}.</p>}
                  {r.filmed && <Line r={r} pid={pid} />}
                  <button type="button" onClick={() => openGame(r.game.id)} className="min-h-11 self-start font-medium text-primary hover:underline">Open the game</button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {rows.length > 10 && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-11 self-start text-xs font-semibold underline">{all ? "Show fewer" : `Show all ${rows.length} games`}</button>}
    </div>
  )
}

/** The clips stat entry tagged to a player, each as the play it shows when the shot log has one inside the stretch. */
function Reel({ state, pid }: DrawnProps) {
  const clips = useMemo(() => state.games.flatMap((g) => (g.plays ?? []).filter((p) => p.playerId === pid).map((p) => {
    const inside = gameClips(state, g).filter((c) => c.kind !== "still" && c.time >= p.start - 1 && c.time <= p.end + 1)
    const clip: Clip = inside.find((c) => c.playerId === pid) ?? inside.find((c) => c.who?.includes(pid)) ?? {
      gameId: g.id, date: g.date, time: p.start, from: p.start, to: p.end, playerId: pid, kind: p.type === "lowlight" ? "lowlight" : "marked", label: p.type === "lowlight" ? "Lowlight" : "Highlight", score: 0,
    }
    return { id: p.id, date: g.date, low: p.type === "lowlight", clip }
  })).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")), [state, pid])
  if (!clips.length) return <Empty>No clips tagged to {playerName(state, pid)} yet.</Empty>
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {clips.map((c) => (
        <div key={c.id} className="flex min-w-0 flex-col gap-1">
          <p className={cn("text-xs font-semibold", c.low ? "text-neg" : "text-pos")}>{c.low ? "Lowlight" : "Highlight"}</p>
          <ClipTile state={state} clip={c.clip} />
        </div>
      ))}
    </div>
  )
}

export const DRAWN: Record<string, { label?: string; draw: (p: DrawnProps) => ReactNode }> = {
  "Shot Types": { draw: (p) => <ShotKinds {...p} /> },
  "Self-Creation": { label: "On their own", draw: (p) => <OwnShots {...p} /> },
  "Resistance Faced & Shot-Making Added": { label: "Tough shots", draw: (p) => <HardShots {...p} /> },
  "Shooting by Direction": { draw: (p) => <Ends {...p} /> },
  "Passing Quality & Volume": { label: "Looks set up", draw: (p) => <PassLooks {...p} /> },
  "Assisted By": { label: "Set up by", draw: (p) => <SetUpBy {...p} /> },
  "Defensive Load": { draw: (p) => <Load {...p} /> },
  "Contest Quality & Engagement": { draw: (p) => <Contests {...p} /> },
  "Head-to-Head: As Scorer": { draw: (p) => <Versus {...p} side="scorer" /> },
  "Head-to-Head: As Defender": { draw: (p) => <Versus {...p} side="defender" /> },
  "Old Site Seasons": { draw: (p) => <OldSeasons {...p} /> },
  "Game Log": { draw: (p) => <GameLog {...p} /> },
  "Highlights & Lowlights": { draw: (p) => <Reel {...p} /> },
}
