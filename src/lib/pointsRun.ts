// How a game's points piled up (asked 2026-12-31): every scorer's points climbing basket by basket, who led the scoring and from when, and
// the longest stretch one player did all of a team's scoring. It takes the odds timeline's steps, so a game scored live with no film has
// one too. One game's own line, whatever the Filters. No imports.

export const MIN_BASKETS = 4
export const MIN_RUN = 3 // straight baskets for one team by the same player worth a mention

export interface RunStep { scorerId: string; points: number; side: "A" | "B"; a: number; b: number }
export interface RunLine { id: string; side: "A" | "B"; total: number; baskets: number; line: number[] } // line: points after each basket, from 0
export interface PointsRun {
  n: number
  lines: RunLine[] // most points first
  top: { ids: string[]; points: number; from: [number, number] | null } // the leading scorer, and the score once nobody caught them again (null: ahead from the first basket, or tied)
  solo: { id: string; side: "A" | "B"; baskets: number; points: number; from: [number, number]; to: [number, number] } | null
}

export function pointsRun(steps: RunStep[]): PointsRun | null {
  if (steps.length < MIN_BASKETS) return null
  const by = new Map<string, RunLine>()
  for (const s of steps) if (!by.has(s.scorerId)) by.set(s.scorerId, { id: s.scorerId, side: s.side, total: 0, baskets: 0, line: [0] })
  for (const s of steps) {
    const mine = by.get(s.scorerId)!
    mine.total += s.points
    mine.baskets++
    for (const l of by.values()) l.line.push(l.total)
  }
  const lines = [...by.values()].sort((p, q) => q.total - p.total || p.baskets - q.baskets || p.id.localeCompare(q.id))
  const best = lines[0].total
  const ids = lines.filter((l) => l.total === best).map((l) => l.id)
  let from: [number, number] | null = null
  if (ids.length === 1) {
    // Back from the end to the last basket after which someone was level or ahead.
    let i = steps.length
    while (i > 0 && lines.slice(1).every((l) => l.line[i] < lines[0].line[i])) i--
    from = i === 0 ? null : [steps[i].a, steps[i].b]
  }
  let solo: PointsRun["solo"] = null
  for (const side of ["A", "B"] as const) {
    let run: NonNullable<PointsRun["solo"]> | null = null
    steps.forEach((s) => {
      if (s.side !== side) return
      const was: [number, number] = side === "A" ? [s.a - s.points, s.b] : [s.a, s.b - s.points]
      if (run && run.id === s.scorerId) {
        run.baskets++
        run.points += s.points
        run.to = [s.a, s.b]
      } else run = { id: s.scorerId, side, baskets: 1, points: s.points, from: was, to: [s.a, s.b] }
      if (run.baskets >= MIN_RUN && (!solo || run.baskets > solo.baskets || (run.baskets === solo.baskets && run.points > solo.points))) solo = { ...run }
    })
  }
  return { n: steps.length, lines, top: { ids, points: best, from }, solo }
}

/** The two facts in words. `name` gives a player's name. */
export function pointsRunWords(r: PointsRun, name: (id: string) => string): string[] {
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0])
  const out: string[] = []
  const { top, solo } = r
  if (top.ids.length > 1) out.push(`${list(top.ids.map(name))} tied for the most points with ${top.points}.`)
  else out.push(`${name(top.ids[0])} led the scoring with ${top.points}, ${top.from ? `in front for good from ${top.from[0]}-${top.from[1]}` : "in front from the first basket"}.`)
  if (solo) out.push(`${name(solo.id)} scored ${solo.baskets} straight baskets for Team ${solo.side}, from ${solo.from[0]}-${solo.from[1]} to ${solo.to[0]}-${solo.to[1]}.`)
  return out
}
