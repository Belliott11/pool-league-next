import type { PooleanState } from "@/lib/types"

// How many games fit tonight (Set Up Tonight): how long a game takes per point of its target, learned from every game with a length
// (a live game's own start and end times, else its stretch of the recording), and the break between games (the gap to the next game
// in the same recording or the same live night). Games stopped early are left out.
export const TARGETS = [21, 16, 15, 11] // the usual targets, longest first
const DEFAULT_GAP = 3 // minutes between games before any are measured

export interface GameLength {
  minutes: number
  target: number
}

type G = PooleanState["games"][number]
const span = (g: G): [number, number] | null => {
  if (g.startedAt && g.endedAt) {
    const a = Date.parse(g.startedAt) / 60000
    const b = Date.parse(g.endedAt) / 60000
    return b > a ? [a, b] : null
  }
  if (g.masterVideoId && typeof g.videoStart === "number" && typeof g.videoEnd === "number" && g.videoEnd > g.videoStart) return [g.videoStart / 60, g.videoEnd / 60]
  return null
}
const counts = (g: G) => !g.stoppedEarly && !g.test && (g.liveTarget ?? 0) > 0

export function gameLengths(state: PooleanState): GameLength[] {
  const out: GameLength[] = []
  for (const g of state.games) {
    const s = counts(g) ? span(g) : null
    if (s) out.push({ minutes: s[1] - s[0], target: g.liveTarget! })
  }
  return out
}

// Gaps between one game's end and the next game's start in the same recording, or on the same live night.
function gaps(state: PooleanState): number[] {
  const groups = new Map<string, [number, number][]>()
  for (const g of state.games) {
    const s = span(g)
    if (!s) continue
    const key = g.startedAt && g.endedAt ? `live|${g.date}` : `rec|${g.masterVideoId}`
    groups.set(key, [...(groups.get(key) ?? []), s])
  }
  const out: number[] = []
  for (const list of groups.values()) {
    list.sort((x, y) => x[0] - y[0])
    for (let i = 1; i < list.length; i++) {
      const d = list[i][0] - list[i - 1][1]
      if (d >= 0 && d < 30) out.push(d)
    }
  }
  return out
}
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

export interface NightPlan {
  perGame: number // minutes for a game to this target
  gap: number // minutes between games
  games: number // games that fit in the time left
  measured: number // games the lengths come from
}

export function planNight(state: PooleanState, target: number, minutesLeft: number): NightPlan | null {
  const lens = gameLengths(state)
  if (!lens.length) return null
  const perPoint = lens.reduce((n, l) => n + l.minutes, 0) / lens.reduce((n, l) => n + l.target, 0)
  const gs = gaps(state)
  const gap = gs.length ? median(gs) : DEFAULT_GAP
  const perGame = perPoint * target
  const games = minutesLeft > 0 ? Math.max(0, Math.floor((minutesLeft + gap) / (perGame + gap))) : 0
  return { perGame, gap, games, measured: lens.length }
}

// The longest usual target that still fits `wanted` games, or null when none does.
export function targetToFit(state: PooleanState, wanted: number, minutesLeft: number): number | null {
  for (const t of TARGETS) {
    const p = planNight(state, t, minutesLeft)
    if (p && p.games >= wanted) return t
  }
  return null
}
