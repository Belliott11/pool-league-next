import { useMemo } from "react"
import { Dumbbell } from "@/components/Dumbbell"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { computeLeagueDirectionSplits, directionLabel } from "@/lib/legacy-core"

// Shooting toward each end (2026-12-31, in place of the classic "Shooting & Wins by Direction" lists of numbers): how often shots go in, true
// shooting and how often teams win, one dot an end. The numbers are the classic layer's own.
interface End { fga: number; fgPct: number | null; tsPct: number | null; wins: number; losses: number; ties: number; winPct: number | null }

export function DirectionCard({ version }: { version: unknown }) {
  const { left, right } = useMemo(() => computeLeagueDirectionSplits() as unknown as { left: End; right: End }, [version]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!left.fga && !right.fga) return null
  const word = directionLabel as unknown as (d: string) => string
  const [l, r] = [word("left"), word("right")]
  const row = (name: string, a: number | null, b: number | null, note: string) => ({ id: null, name, from: a === null ? null : a / 100, to: b === null ? null : b / 100, note, label: `${name}: ${a === null ? "too few" : Math.round(a) + "%"} toward the ${l.toLowerCase()}, ${b === null ? "too few" : Math.round(b) + "%"} toward the ${r.toLowerCase()}` })
  const rec = (e: End) => `${e.wins}-${e.losses}${e.ties ? `-${e.ties}` : ""}`
  return (
    <Card data-panel="Shooting & Wins by Direction">
      <CardHeader>
        <CardTitle className="font-display">Which end is better?</CardTitle>
        <Hint className="text-sm" text={`How shooting and winning go toward each end of the pool, to see whether the sun costs anything. Toward the ${l.toLowerCase()} there are ${left.fga} shots, toward the ${r.toLowerCase()} ${right.fga}. Only games with the direction set in stat entry.`} />
      </CardHeader>
      <CardContent className="text-sm">
        <Dumbbell from={`Toward the ${l.toLowerCase()}`} to={`Toward the ${r.toLowerCase()}`} kind="pct" unit="" last="Gap" rows={[
          row("Shots", left.fgPct, right.fgPct, `Shots that go in: ${left.fga} and ${right.fga} taken`),
          row("TS%", left.tsPct, right.tsPct, "True shooting, which counts a 3 for more"),
          row("Wins", left.winPct, right.winPct, `Teams shooting that way: ${rec(left)} and ${rec(right)}`),
        ]} />
      </CardContent>
    </Card>
  )
}
