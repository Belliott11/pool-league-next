// The league's scoring rule: first to the target, and you have to win by 2. Everything that asks "is the game over" or "who is
// likely to win from here" goes through this file, so the rule lives in one place.
export const WIN_BY = 2

export const gameOver = (a: number, b: number, target: number) => (a >= target || b >= target) && Math.abs(a - b) >= WIN_BY

// Point values of a made basket and how often each happens, e.g. [[1, 0.01], [2, 0.81], [3, 0.18]].
export type Mix = [number, number][]

// Once both teams are within WIN_BY - 1 of the target, only the margin matters: whoever gets WIN_BY ahead wins. Those few margins feed
// each other in a loop, so they are solved by repeating the update until it settles.
// The loop stops once nothing moves by more than a trillionth (it used to run 500 times every call).
// Answers are kept: the live odds ask the same questions over and over (a game page asked about a hundred times, which froze it for
// about three seconds on a phone, measured 2026-11-26). Each table is cleared when it gets large, so memory stays small.
const mixKey = (mix: Mix) => mix.map(([k, w]) => `${k}:${w}`).join(",")
const deuces = new Map<string, (d: number) => number>()
const wins = new Map<string, number>()
const KEEP = 5000

function deuce(q: number, mix: Mix): (d: number) => number {
  const key = `${q}|${mixKey(mix)}`
  const kept = deuces.get(key)
  if (kept) return kept
  const p = new Map<number, number>()
  for (let d = -WIN_BY + 1; d < WIN_BY; d++) p.set(d, 0.5)
  const at = (d: number) => (d >= WIN_BY ? 1 : d <= -WIN_BY ? 0 : p.get(d)!)
  for (let i = 0; i < 500; i++) {
    let moved = 0
    for (let d = -WIN_BY + 1; d < WIN_BY; d++) {
      const v = mix.reduce((n, [k, w]) => n + w * (q * at(d + k) + (1 - q) * at(d - k)), 0)
      moved = Math.max(moved, Math.abs(v - p.get(d)!))
      p.set(d, v)
    }
    if (moved < 1e-12) break
  }
  if (deuces.size > KEEP) deuces.clear()
  deuces.set(key, at)
  return at
}

// Chance team A wins from a score of a to b, when each basket goes to A with chance q and is worth points in `mix`.
export function raceWin(a: number, b: number, target: number, q: number, mix: Mix): number {
  const key = `${a}|${b}|${target}|${q}|${mixKey(mix)}`
  const kept = wins.get(key)
  if (kept !== undefined) return kept
  const v = raceFrom(a, b, target, q, mix)
  if (wins.size > KEEP) wins.clear()
  wins.set(key, v)
  return v
}

// Worked out as a table of numbers from the target back to the score asked (2026-12-31). It was a recursion that kept its answers under text
// keys, which took most of the time a page of live odds needed on a phone. The same sums in the same order, so the same answers exactly
// (raceTable.test.ts). Only scores with both teams short of the target, and not both at `floor` or past it, are still open.
function raceFrom(a: number, b: number, target: number, q: number, mix: Mix): number {
  const tie = deuce(q, mix)
  const floor = target - WIN_BY + 1
  const wide = Math.max(target, 1)
  const v = new Float64Array(wide * wide)
  const at = (x: number, y: number): number => {
    if (x >= target && x - y >= WIN_BY) return 1
    if (y >= target && y - x >= WIN_BY) return 0
    if (Math.min(x, y) >= floor) return tie(x - y)
    return v[x * wide + y]
  }
  for (let x = target - 1; x >= a; x--) {
    for (let y = target - 1; y >= b; y--) {
      if (Math.min(x, y) >= floor) continue
      let n = 0
      for (let i = 0; i < mix.length; i++) n += mix[i][1] * (q * at(x + mix[i][0], y) + (1 - q) * at(x, y + mix[i][0]))
      v[x * wide + y] = n
    }
  }
  return at(a, b)
}

// A short line for the scoreboard: who won, who is one basket from it, or how far there is to go.
export function raceLine(a: number, b: number, target: number): string {
  const lead = a > b ? "A" : "B"
  const hi = Math.max(a, b)
  if (gameOver(a, b, target)) return `Team ${lead} won, ${hi} to ${Math.min(a, b)}.`
  if (a === b) return hi >= target - 1 ? `Tied at ${a}. Win by ${WIN_BY}.` : `Tied. First to ${target}, win by ${WIN_BY}.`
  if (hi >= target) return `Team ${lead} leads by ${hi - Math.min(a, b)} at ${hi}. Win by ${WIN_BY}.`
  return `Team ${lead} leads by ${Math.abs(a - b)}. ${target - hi} to go.`
}
