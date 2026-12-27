import { useCallback, useEffect, useMemo, useState } from "react"
import { pulse } from "@/lib/feel"
import { Check, Plus, Target, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { getClient } from "@/lib/cloud"
import { GOALS, MAX_GOALS, goalDef, goalSeason, lastSummerWords, loadGoals, progress, saveGoal, type Goal, type GoalKind } from "@/lib/goals"
import { goalIdeas, type GoalIdea } from "@/lib/goalIdeas"
import { myPlayerId, useWho } from "@/lib/identity"
import { workOnLabels } from "@/lib/playerGlance"
import { playerName } from "@/lib/players"
import type { PooleanState } from "@/lib/types"

const GROUPS = [...new Set(GOALS.map((g) => g.group))] // the picker's headings, in order

// Summer goals on the Player page (src/lib/goals.ts): up to MAX_GOALS (five), set from the player's own phone, with how close they are.
// `scouted` is the league data the scouting report above it reads (the classic layer is synced to it), for the suggested goals.
export function SummerGoals({ state, pid, scouted = state }: { state: PooleanState; pid: string; scouted?: PooleanState }) {
  const client = getClient()
  const who = useWho()
  const mine = myPlayerId(who, state.players) === pid
  const season = goalSeason(state)
  const [goals, setGoals] = useState<Goal[] | null>(null)
  const [editing, setEditing] = useState(false)
  const refresh = useCallback(() => {
    if (client) void loadGoals(client, season).then((all) => setGoals(all.filter((g) => g.player === pid)))
  }, [client, season, pid])
  useEffect(refresh, [refresh])
  const [failed, setFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const ideas = useMemo(
    () => (mine && goals && goals.length < MAX_GOALS ? goalIdeas(state, pid, season, workOnLabels(scouted, pid), goals.map((g) => g.goal)) : []),
    [state, scouted, pid, season, mine, goals],
  )
  const add = async (g: GoalIdea, el: Element) => {
    if (!client || !goals) return
    const slot = Array.from({ length: MAX_GOALS }, (_, i) => i + 1).find((n) => !goals.some((x) => x.slot === n))
    if (!slot) return
    setAdding(true)
    const ok = await saveGoal(client, season, pid, slot, g.kind, g.target)
    setAdding(false)
    setFailed(!ok)
    if (ok) pulse(el.closest('[data-slot="card"]'))
    if (ok) refresh()
  }
  if (!client || goals === null) return null
  if (!goals.length && !mine) return null
  const name = playerName(state, pid)
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
            <Target aria-hidden className="size-4 text-accent" /> {mine ? "Your" : `${name}'s`} goals for summer {season}
          </h2>
          {mine && !editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {goals.length ? "Change" : "Set goals"}
            </Button>
          )}
        </div>
        {!goals.length && !editing && <p className="text-sm text-muted-foreground">Pick up to five things to hit this summer. Everyone can see them on this page.</p>}
        {!editing &&
          [...goals]
            .sort((a, b) => a.slot - b.slot)
            .map((g) => {
              const p = progress(state, g)
              const def = goalDef(g.goal)!
              return (
                <div key={g.slot} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{def.label(g.target)}</span>
                    {p.done && (
                      <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                        <Check aria-hidden className="size-3.5" /> Done
                      </span>
                    )}
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.share * 100)} aria-label={def.label(g.target)}>
                    <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.round(p.share * 100)}%` }} />
                  </div>
                  <span className="text-xs text-muted-foreground">{p.text}</span>
                </div>
              )
            })}
        {!editing && ideas.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">From your scouting report. Tap one to add it.</p>
            {ideas.map((g) => (
              <button
                key={g.kind}
                type="button"
                disabled={adding}
                onClick={(e) => void add(g, e.currentTarget)}
                className="flex min-h-11 items-center gap-3 rounded-md border border-dashed px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-60"
              >
                <Plus aria-hidden className="size-4 shrink-0 text-primary" />
                <span>
                  <span className="block font-medium">{g.label}</span>
                  <span className="block text-xs text-muted-foreground">{g.why}</span>
                </span>
              </button>
            ))}
            {failed && <p role="alert" className="text-sm text-destructive">That goal did not save. If your goals were set on another phone, add it there.</p>}
          </div>
        )}
        {editing && <Editor state={state} pid={pid} season={season} goals={goals} onDone={() => (setEditing(false), refresh())} />}
      </CardContent>
    </Card>
  )
}

function Editor({ state, pid, season, goals, onDone }: { state: PooleanState; pid: string; season: string; goals: Goal[]; onDone: () => void }) {
  const client = getClient()!
  // One row a saved goal, in slot order, or one empty row to start. Saving numbers them 1, 2, 3... again.
  type Row = { kind: GoalKind | ""; target: string }
  const [rows, setRows] = useState<Row[]>(() => {
    const had = [...goals].sort((a, b) => a.slot - b.slot).map((g): Row => ({ kind: g.goal, target: String(g.target) }))
    return had.length ? had : [{ kind: "", target: "" }]
  })
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const hints = useMemo(
    () =>
      rows.map((r) => (r.kind ? lastSummerWords(state, r.kind, pid, season) : "")),
    [rows, state, pid, season],
  )
  const save = async (el?: Element) => {
    setBusy(true)
    const keep = rows.filter((r) => r.kind && r.target !== "" && Number.isFinite(Number(r.target)) && Number(r.target) >= 0)
    // Every slot at once, not one after another (2026-12-16).
    const saves: Promise<boolean>[] = []
    for (let slot = 1; slot <= MAX_GOALS; slot++) {
      const r = keep[slot - 1]
      const had = goals.some((g) => g.slot === slot)
      if (r) saves.push(saveGoal(client, season, pid, slot, r.kind as GoalKind, Number(r.target)))
      else if (had) saves.push(saveGoal(client, season, pid, slot, null, null))
    }
    const ok = (await Promise.all(saves)).every(Boolean)
    setBusy(false)
    // The editor closes on save, so the card around it takes the pulse.
    if (ok) pulse(el?.closest('[data-slot="card"]'))
    if (ok) onDone()
    else setMsg("Those goals belong to another phone, so they can only be changed from it.")
  }
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Goal ${i + 1}`}
              value={r.kind}
              onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, kind: e.target.value as GoalKind | "" } : x)))}
              className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
            >
              <option value="">Pick a goal</option>
              {GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {GOALS.filter((g) => g.group === group).map((g) => (
                    <option key={g.kind} value={g.kind}>
                      {g.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <Input
              aria-label={`Target for goal ${i + 1}`}
              type="number"
              inputMode="decimal"
              min={0}
              step={r.kind ? goalDef(r.kind)!.step : 1}
              placeholder="Target"
              value={r.target}
              disabled={!r.kind}
              onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, target: e.target.value } : x)))}
              className="w-24"
            />
            {rows.length > 1 && (
              <Button size="icon" variant="ghost" aria-label={`Remove goal ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                <X aria-hidden className="size-4" />
              </Button>
            )}
          </div>
          {hints[i] && <span className="text-xs text-muted-foreground">{hints[i]}</span>}
        </div>
      ))}
      {rows.length < MAX_GOALS && (
        <Button size="sm" variant="outline" className="self-start" onClick={() => setRows([...rows, { kind: "", target: "" }])}>
          <Plus aria-hidden className="size-4" /> Add another goal
        </Button>
      )}
      {msg && <p className="text-sm text-destructive">{msg}</p>}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={(e) => void save(e.currentTarget)}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
