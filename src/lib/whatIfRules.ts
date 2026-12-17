// What-if rules on the Rules page: the league's own trips (each trip scores a 2 or a 3 at the league's rates, the ball changes hands
// after every trip) played out under other rules: the target, what a 3 is worth, and the winning margin. Players keep shooting as they do
// now, so this shows what a rule does on its own, before anyone changes how they play. Seeded, so every phone shows the same numbers.
export interface Rules {
  target: number
  three: number // points a 3 is worth
  winBy: number
}
export const CURRENT: Rules = { target: 21, three: 3, winBy: 2 }
const GAMES = 3000
const CAP = 400 // trips; a game this long is called (never reached at the league's rates)

export interface RuleResult {
  trips: number // per game
  favWin: number // the favourite's chance
  threeShare: number // share of points from 3s
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Each side's trip rates for a scoring edge `d` (the favourite's rates times 1 + d, the underdog's times 1 - d).
function play(r: Rules, rates: { t2: number; t3: number }, d: number, seed: number): RuleResult {
  const rand = rng(seed)
  let trips = 0
  let favWins = 0
  let threes = 0
  let points = 0
  for (let g = 0; g < GAMES; g++) {
    const score = [0, 0]
    let ball = g % 2
    let n = 0
    for (; n < CAP; n++) {
      const k = ball === 0 ? 1 + d : 1 - d
      const x = rand()
      if (x < rates.t3 * k) {
        score[ball] += r.three
        threes += r.three
        points += r.three
      } else if (x < (rates.t3 + rates.t2) * k) {
        score[ball] += 2
        points += 2
      }
      ball = 1 - ball
      const [a, b] = score
      if ((a >= r.target || b >= r.target) && Math.abs(a - b) >= r.winBy) break
    }
    trips += n + 1
    if (score[0] > score[1]) favWins++
  }
  return { trips: trips / GAMES, favWin: favWins / GAMES, threeShare: points ? threes / points : 0 }
}

// The edge that gives the favourite `fav` under `base` rules, by halving (the result moves with the edge, give or take the draw).
const edges = new Map<string, number>()
function edgeFor(base: Rules, rates: { t2: number; t3: number }, fav: number): number {
  const key = JSON.stringify([base, rates, fav])
  const kept = edges.get(key)
  if (kept !== undefined) return kept
  let lo = 0
  let hi = 0.9
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    if (play(base, rates, mid, 7).favWin < fav) lo = mid
    else hi = mid
  }
  edges.set(key, (lo + hi) / 2)
  return (lo + hi) / 2
}

export function simulateRules(r: Rules, rates: { t2: number; t3: number }, fav: number, base: Rules = CURRENT): RuleResult {
  return play(r, rates, edgeFor(base, rates, fav), 11)
}
