// Too close to call (asked 2026-12-26: rankings put players in order however small the gap, on a handful of filmed games). Every number
// the Leaderboard ranks is a total over a total (points over normal-length games, makes over shots, wins over games), so how far it could
// be off comes from how much each game strays from the player's own number.
//
// For one player with games of x over w and a number v = X / W, each game misses by x - v * w. A handful of games says little about one
// player's own swing, so the misses are pooled over everyone: s2 = sum of misses squared / sum of W * (n - 1) / n, and a player's number
// is off by about sqrt(s2 / W). More games, or more shots for a percentage, make a tighter range.
//
// The range is the middle 80% (RANGE_Z, as on Net rating and the form rating). Two players are too close to call when their gap is within
// TIE_Z times the two uncertainties together: at that line the one ahead is truly ahead about 3 times in 4. It was RANGE_Z (9 in 10) for
// a few hours on 2026-12-26, which tied most of the league (Ben: "Make the threshold for ties tighter").

export const RANGE_Z = 1.28
export const TIE_Z = 0.67
export const MIN_SPARE = 5 // games beyond each player's first, over everyone, before a stat's swing can be measured at all

export interface Obs { x: number; w: number }

/** How far each player's number (sum of x over sum of w) is likely off, one standard error; empty when there are too few games. */
export function errors(games: Map<string, Obs[]>): Map<string, number> {
  let miss = 0, room = 0, spare = 0
  const weight = new Map<string, number>()
  for (const [id, gs] of games) {
    const W = gs.reduce((n, g) => n + g.w, 0)
    if (!(W > 0)) continue
    weight.set(id, W)
    if (gs.length < 2) continue
    const v = gs.reduce((n, g) => n + g.x, 0) / W
    for (const g of gs) miss += (g.x - v * g.w) ** 2
    room += (W * (gs.length - 1)) / gs.length
    spare += gs.length - 1
  }
  if (spare < MIN_SPARE || room <= 0) return new Map()
  const s2 = miss / room
  return new Map([...weight].map(([id, W]) => [id, Math.sqrt(s2 / W)]))
}

/** True when the gap between two numbers is within what chance alone would do. With no error known, only an exact tie is. */
export function tooClose(a: { value: number; se: number | null }, b: { value: number; se: number | null }): boolean {
  const gap = Math.abs(a.value - b.value)
  if (gap < 1e-9) return true
  if (a.se === null || b.se === null) return false
  return gap < TIE_Z * Math.hypot(a.se, b.se)
}

export interface Place { place: number; tied: boolean }

/** The place of each row, best first: a row too close to call with the first of its group shares that place, and the first one clearly
 * behind starts the next group at its own position. */
export function places(rows: { value: number; se: number | null }[]): Place[] {
  const at: number[] = []
  let head = 0
  rows.forEach((r, i) => {
    if (i > 0 && !tooClose(rows[head], r)) head = i
    at.push(head)
  })
  return at.map((h) => ({ place: h + 1, tied: at.filter((x) => x === h).length > 1 }))
}
