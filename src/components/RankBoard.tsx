import { useMemo, useRef, useState } from "react"
import { ListOrdered } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { places } from "@/lib/closeCall"
import { Hint } from "@/components/Hint"
import { filters } from "@/lib/filters"
import { useFlip } from "@/lib/flip"
import { playerName } from "@/lib/players"
import { boardNote, boardSeasons, formatStat, minWords, rangeWords, rankBoard, STAT_GROUPS, STATS, type StatKey } from "@/lib/rankBoard"
import { settleLine, statSignal } from "@/lib/statSignal"
import type { PooleanState } from "@/lib/types"

// The leaderboard: pick a season and a stat, see everyone ranked (rankBoard.ts). The phone remembers the last pick.

const KEY = "pooleanRankBoard"

function load(): { stat: StatKey; season: string } | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null")
  } catch {
    return null
  }
}

export function RankBoardCard({ state, onOpenPlayer }: { state: PooleanState; onOpenPlayer: (id: string) => void }) {
  const seasons = useMemo(() => boardSeasons(state), [state])
  const saved = load()
  // "Points" (a total) became "Points a game" on 2026-12-14; a phone that had it picked keeps scoring.
  const savedStat = (saved?.stat as string) === "pts" ? "ppg" : saved?.stat
  const [stat, setStat] = useState<StatKey>(savedStat && STATS.some((s) => s.key === savedStat) ? savedStat : "wins")
  const [season, setSeason] = useState<string>(saved && (saved.season === "all" || seasons.includes(saved.season)) ? saved.season : (seasons[0] ?? "all"))
  // The Filters can change without a new copy of the league data, so the board is worked out again when they do.
  const f = JSON.stringify(filters())
  const rows = useMemo(() => rankBoard(state, stat, season), [state, stat, season, f])
  const def = STATS.find((s) => s.key === stat)!
  const signals = useMemo(() => statSignal(state), [state, f])
  const settle = settleLine(signals.find((s) => s.key === stat))
  const pick = (next: { stat?: StatKey; season?: string }) => {
    const v = { stat: next.stat ?? stat, season: next.season ?? season }
    setStat(v.stat)
    setSeason(v.season)
    try {
      localStorage.setItem(KEY, JSON.stringify(v))
    } catch {
      /* private mode: just not remembered */
    }
  }
  const list = useRef<HTMLOListElement>(null)
  useFlip(list, rows)
  const ranked = rows.filter((r) => r.qualified)
  const rest = rows.filter((r) => !r.qualified)
  const at = places(ranked)
  const ranges = ranked.some((r) => r.se !== null)
  const select = "h-10 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListOrdered className="size-4" aria-hidden /> Leaderboard
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">
            Season
            <select className={select} value={season} onChange={(e) => pick({ season: e.target.value })}>
              {seasons.map((y) => (
                <option key={y} value={y}>
                  Summer {y}
                </option>
              ))}
              <option value="all">All time</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-[1.4] flex-col gap-1 text-xs text-muted-foreground">
            Ranked by
            <select className={select} value={stat} onChange={(e) => pick({ stat: e.target.value as StatKey })}>
              {STAT_GROUPS.map((g) => (
                <optgroup key={g} label={g}>
                  {STATS.filter((s) => s.group === g).map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        {ranked.length === 0 && rest.length === 0 ? (
          <p className="text-muted-foreground">Nothing to rank yet for this season.</p>
        ) : (
          <ol ref={list} className="flex flex-col">
            {ranked.map((r, i) => (
              <li key={r.id} data-flip={r.id} className="flex items-center gap-3 border-t py-1.5 first:border-t-0">
                <span className="w-7 text-right tabular-nums text-muted-foreground">
                  <span aria-hidden>
                    {at[i].tied ? "T" : ""}
                    {at[i].place}
                  </span>
                  <span className="sr-only">{at[i].tied ? `Tied for ${at[i].place}` : at[i].place}</span>
                </span>
                <button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:underline" onClick={() => onOpenPlayer(r.id)}>
                  {playerName(state, r.id)}
                </button>
                <span className="hidden text-xs text-muted-foreground sm:inline">{r.sample}</span>
                <span className="min-w-16 text-right">
                  <span className="block font-display text-base font-bold tabular-nums">{formatStat(def, r.value)}</span>
                  {r.se !== null && <span className="block text-xs whitespace-nowrap tabular-nums text-muted-foreground">{rangeWords(def, r)}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {rest.length > 0 && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">
              {rest.length} more with too few {minWords(def)} to rank
            </summary>
            <ul className="mt-1 flex flex-col">
              {rest.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-0.5 italic">
                  <span>{playerName(state, r.id)}</span>
                  <span className="tabular-nums">
                    {formatStat(def, r.value)} ({r.sample})
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {ranges && (
          <Hint
            className="text-xs"
            text="T means too close to call with the first player at that place. The small numbers are the range each player's number likely sits in (4 times in 5), going by how much games swing. More games make it tighter."
          />
        )}
        <p className="text-xs text-muted-foreground">
          {boardNote(def)}
          {settle && <> {settle}</>}
        </p>
      </CardContent>
    </Card>
  )
}
