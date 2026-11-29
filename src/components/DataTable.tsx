import { ChevronDown, ChevronUp } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { EmptyState } from "@/components/EmptyState"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { compareForSort } from "@/lib/legacy-core"
import { isLowSample, lowSampleNote, type Sample } from "@/lib/sampleSize"

// Column shape shared with the classic site's *_COLUMNS arrays (extracted into legacy-core.ts):
// accessor gives the sortable value, display (optional) the text shown.
export interface Column<R> {
  key: string
  label: string
  accessor: (r: R) => unknown
  display?: (r: R) => string
  tooltip?: string
  advanced?: boolean
  // How much data is behind this value: printed next to it, and marked (italic, and a dashed border on phone cards) or hidden when thin. Never faded: that drops the text below readable contrast.
  sample?: (r: R) => Sample | null
}

export interface Sort {
  key: string
  dir: "asc" | "desc"
}

interface Props<R> {
  columns: Column<R>[]
  rows: R[]
  rowKey: (r: R, i: number) => string
  defaultSort?: Sort
  // The first column (usually the player) renders custom content, e.g. an avatar and link.
  renderFirst?: (r: R) => ReactNode
  // Column that gets the big number on the mobile card (defaults to the current sort column).
  heroKey?: string
  // Mark whoever leads / trails each numeric column, given which columns are neutral / lower-better.
  highlight?: { neutral: Set<string>; lowerBetter: Set<string>; skip?: Set<string> }
  empty?: string
  emptyHint?: string
  hideLow?: boolean // show a dash in place of values with too little behind them
}

// A row built on very few games is shown fainter, in every table that carries a games-played count.
const THIN_GAMES = 3
const THIN_NOTE = `Fewer than ${THIN_GAMES} games, so this can change a lot`
const thin = (r: unknown) => {
  const gp = (r as { gp?: unknown }).gp
  return typeof gp === "number" && gp > 0 && gp < THIN_GAMES
}

// Where a value sits in its column: bars grow from zero, so a column with negatives draws aqua to the
// right of the zero line and crimson to the left, and an all-positive column is a plain neutral bar.
interface Range {
  lo: number
  hi: number
}
function geometry(v: number, r: Range) {
  const span = r.hi - r.lo
  const zero = ((0 - r.lo) / span) * 100
  const p = ((v - r.lo) / span) * 100
  return { left: Math.min(p, zero), width: Math.abs(p - zero) }
}
function barTone(v: number, r: Range, mode: "plain" | "sorted" | "strong") {
  if (r.lo < 0) {
    if (mode === "strong") return v < 0 ? "bg-neg/60" : "bg-pos/60"
    return v < 0 ? "bg-neg/25" : "bg-pos/25"
  }
  if (mode === "strong") return "bg-foreground/35"
  return mode === "sorted" ? "bg-primary/15" : "bg-foreground/[0.07]"
}

// On phones each player card shows the headline stats and tucks the rest behind a tap.
const PHONE_STATS = 4 // stats on a phone card before "More stats", so a list of cards stays short
const PHONE_CARDS = 4

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
export function decodeEntities(text: string): string {
  // Some text is escaped twice on its way here (&amp;#39;), so keep going until nothing is left to turn back.
  const once = (t: string) => t.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (m, e: string) => {
    if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? m
    const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return Number.isFinite(code) ? String.fromCodePoint(code) : m
  })
  let out = text
  for (let n = 0; n < 3; n++) {
    const next = once(out)
    if (next === out) break
    out = next
  }
  return out
}

function cellText<R>(col: Column<R>, r: R): string {
  if (col.display) return col.display(r)
  const v = col.accessor(r)
  return v === null || v === undefined ? "-" : String(v)
}

// The classic site's cell formatters sometimes return small HTML snippets (a line break and a hint
// span). They are built from our own numbers and escaped names, so they are rendered as markup.
function Cell<R>({ col, r, hideLow }: { col: Column<R>; r: R; hideLow?: boolean }) {
  const s = col.sample?.(r) ?? null
  if (s && isLowSample(s) && hideLow) return <span className="text-muted-foreground" title={lowSampleNote(s)}>-</span>
  const text = cellText(col, r)
  // The classic formatters escape their text for innerHTML (an apostrophe becomes &#39;). With no markup in it
  // the text is shown as plain text here, so turn those escapes back into characters.
  return text.includes("<") ? <span dangerouslySetInnerHTML={{ __html: text }} /> : <>{decodeEntities(text)}</>
}

export function DataTable<R>({ columns, rows, rowKey, defaultSort, renderFirst, heroKey, highlight, empty, emptyHint, hideLow }: Props<R>) {
  const [sort, setSort] = useState<Sort | null>(defaultSort ?? null)
  const [allCards, setAllCards] = useState(false)

  // With low-sample values hidden, a column is sorted, ranked and highlighted on the values still showing; hidden ones sink to the bottom.
  const hidden = (col: Column<R>, r: R) => !!hideLow && !!col.sample && isLowSample(col.sample(r) as Sample)
  const sorted = useMemo(() => {
    const col = sort ? columns.find((c) => c.key === sort.key) : undefined
    if (!col || !sort) return rows
    return [...rows].sort((a, b) => Number(hidden(col, a)) - Number(hidden(col, b)) || compareForSort(col.accessor(a), col.accessor(b), sort.dir))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, sort, hideLow])

  const marks = useMemo(() => {
    const best: Record<string, number> = {}
    const worst: Record<string, number> = {}
    if (!highlight) return { best, worst }
    columns.forEach((col, i) => {
      if (i === 0 || highlight.neutral.has(col.key) || highlight.skip?.has(col.key)) return
      const values = rows.filter((r) => !hidden(col, r)).map((r) => col.accessor(r)).filter((v): v is number => typeof v === "number" && !Number.isNaN(v))
      if (values.length === 0) return
      const lower = highlight.lowerBetter.has(col.key)
      const b = lower ? Math.min(...values) : Math.max(...values)
      const w = lower ? Math.max(...values) : Math.min(...values)
      best[col.key] = b
      if (w !== b) worst[col.key] = w
    })
    return { best, worst }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, highlight, hideLow])

  const ranges = useMemo(() => {
    const out: Record<string, Range> = {}
    columns.forEach((col, i) => {
      if (i === 0 || col.key === "last5" || highlight?.skip?.has(col.key)) return
      const vals = rows.filter((r) => !hidden(col, r)).map((r) => col.accessor(r)).filter((v): v is number => typeof v === "number" && Number.isFinite(v))
      if (vals.length < 2) return
      const lo = Math.min(0, ...vals)
      const hi = Math.max(0, ...vals)
      if (hi - lo > 0) out[col.key] = { lo, hi }
    })
    return out
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, highlight, hideLow])

  function toggle(key: string) {
    setSort((cur) => (cur?.key === key ? { key, dir: cur.dir === "desc" ? "asc" : "desc" } : { key, dir: "desc" }))
  }

  if (rows.length === 0) return <EmptyState title={empty ?? "Nothing to show yet"} hint={emptyHint} />

  const first = columns[0]
  const hero = columns.find((c) => c.key === (heroKey ?? sort?.key)) ?? columns[1]

  return (
    <>
      <div className="hidden min-w-0 md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col, i) => (
                <TableHead
                  key={col.key}
                  title={col.tooltip}
                  className={`cursor-pointer select-none ${i === 0 ? "sticky left-0 z-10 bg-card" : ""} ${sort?.key === col.key ? "text-accent" : ""}`}
                  onClick={() => toggle(col.key)}
                >
                  {col.label}
                  {sort?.key === col.key && (sort.dir === "desc" ? <ChevronDown aria-hidden className="ml-0.5 inline size-3.5" /> : <ChevronUp aria-hidden className="ml-0.5 inline size-3.5" />)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((r, i) => (
              <TableRow key={rowKey(r, i)} className={thin(r) ? "italic" : undefined} title={thin(r) ? THIN_NOTE : undefined}>
                {columns.map((col, i) => {
                  if (i === 0) {
                    return (
                      <TableCell key={col.key} className="sticky left-0 z-10 bg-card font-medium">
                        {renderFirst ? renderFirst(r) : <Cell col={col} r={r} hideLow={hideLow} />}
                      </TableCell>
                    )
                  }
                  const v = hidden(col, r) ? null : col.accessor(r)
                  const isBest = marks.best[col.key] !== undefined && v === marks.best[col.key]
                  return (
                    <TableCell
                      key={col.key}
                      title={isBest ? "Season leader in this column" : undefined}
                      className={`relative tabular-nums ${isBest ? "bg-pos/10 font-bold text-foreground" : ""}`}
                    >
                      {ranges[col.key] && typeof v === "number" && Number.isFinite(v) && (
                        <span
                          aria-hidden
                          className={`pointer-events-none absolute inset-y-1 rounded-sm ${barTone(v, ranges[col.key], sort?.key === col.key ? "sorted" : "plain")}`}
                          style={{ left: `${geometry(v, ranges[col.key]).left}%`, width: `${geometry(v, ranges[col.key]).width}%` }}
                        />
                      )}
                      <span className="relative">
                        <Cell col={col} r={r} hideLow={hideLow} />
                      </span>
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {Object.keys(ranges).length > 0 && <p className="text-xs text-muted-foreground">The thin bar under a number shows where it sits between the lowest and highest in this list.</p>}
        {(allCards ? sorted : sorted.slice(0, PHONE_CARDS)).map((r, i) => (
          <Card key={rowKey(r, i)} className={thin(r) ? "border border-dashed italic" : undefined} title={thin(r) ? THIN_NOTE : undefined}>
            <CardContent className="flex flex-col gap-3">
              {/* The player and the column the list is sorted by, on one line: the place in the list, the name, and the number large. */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2 font-medium">
                  <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0">{renderFirst ? renderFirst(r) : <Cell col={first} r={r} />}</span>
                </div>
                {hero && hero.key !== first.key && (
                  <div className="flex shrink-0 flex-col items-end leading-none">
                    <span className="font-display text-2xl font-bold tabular-nums text-accent"><Cell col={hero} r={r} hideLow={hideLow} /></span>
                    <span className="mt-1 text-[11px] text-muted-foreground">{hero.label}</span>
                  </div>
                )}
              </div>
              {(() => {
                const stats = columns.filter((c) => c.key !== first.key && c.key !== hero?.key)
                const renderStat = (c: Column<R>) => {
                  const v = hidden(c, r) ? null : c.accessor(r)
                  const rg = ranges[c.key]
                  return (
                    <div key={c.key} className="flex min-w-0 flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate text-xs text-muted-foreground">{c.label}</span>
                        <span className="text-right tabular-nums font-medium"><Cell col={c} r={r} hideLow={hideLow} /></span>
                      </div>
                      {rg && typeof v === "number" && Number.isFinite(v) && (
                        <div className="relative h-1 rounded-full bg-muted">
                          <span
                            aria-hidden
                            className={`absolute inset-y-0 rounded-full ${barTone(v, rg, "strong")}`}
                            style={{ left: `${geometry(v, rg).left}%`, width: `${geometry(v, rg).width}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )
                }
                return (
                  <>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t pt-3">{stats.slice(0, PHONE_STATS).map(renderStat)}</div>
                    {stats.length > PHONE_STATS && (
                      <details className="group/more">
                        <summary className="cursor-pointer list-none rounded-md border py-2 text-center text-sm font-medium [&::-webkit-details-marker]:hidden">
                          <span className="group-open/more:hidden">More stats ({stats.length - PHONE_STATS})</span>
                          <span className="hidden group-open/more:inline">Fewer stats</span>
                        </summary>
                        <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5">{stats.slice(PHONE_STATS).map(renderStat)}</div>
                      </details>
                    )}
                  </>
                )
              })()}
            </CardContent>
          </Card>
        ))}
        {sorted.length > PHONE_CARDS && (
          <button type="button" aria-expanded={allCards} onClick={() => setAllCards((v) => !v)} className="rounded-lg border bg-card py-2.5 text-sm font-medium">
            {allCards ? `Show top ${PHONE_CARDS}` : `Show all ${sorted.length}`}
          </button>
        )}
      </div>
    </>
  )
}
