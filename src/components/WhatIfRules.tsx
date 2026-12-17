import { useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Hint } from "@/components/Hint"
import { planNight } from "@/lib/nightPlan"
import { tripRates } from "@/lib/shotChoice"
import type { PooleanState } from "@/lib/types"
import { CURRENT, simulateRules, type Rules } from "@/lib/whatIfRules"

// "What if the rules changed?" on the Rules page (whatIfRules.ts): the league's own trips played under another target, 3s worth something
// else, or win by 1, against the rules now.
const FAV = 0.7 // the favourite's chance under the rules now
const pct = (x: number) => `${Math.round(x * 100)}%`

export function WhatIfRulesCard({ state }: { state: PooleanState }) {
  const [rules, setRules] = useState<Rules>(CURRENT)
  const rates = useMemo(() => {
    const { t2, t3 } = tripRates(state)
    return { t2, t3 }
  }, [state])
  const now = useMemo(() => simulateRules(CURRENT, rates, FAV), [rates])
  const then = useMemo(() => simulateRules(rules, rates, FAV), [rates, rules])
  // Minutes from how long games to 21 have taken, scaled by the trips a game takes.
  const perTrip = useMemo(() => {
    const p = planNight(state, CURRENT.target, 0)
    return p ? p.perGame / now.trips : null
  }, [state, now.trips])
  const pick = (label: string, key: keyof Rules, options: number[]) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <select value={rules[key]} onChange={(e) => setRules({ ...rules, [key]: Number(e.target.value) })} className="h-11 rounded-md border bg-background px-2">
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
  const rows: [string, string, string][] = [
    ["Trips a game", now.trips.toFixed(0), then.trips.toFixed(0)],
    ...(perTrip ? ([["Minutes a game", (now.trips * perTrip).toFixed(0), (then.trips * perTrip).toFixed(0)]] as [string, string, string][]) : []),
    ["The favourite wins", pct(now.favWin), pct(then.favWin)],
    ["Points from 3s", pct(now.threeShare), pct(then.threeShare)],
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">What if the rules changed?</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <Hint
          text={`The league's own trips, played out 3,000 times under other rules. Players keep shooting the way they do now, so this is what a rule does on its own, before anyone adjusts. The favourite is a team that wins ${pct(FAV)} of the time under today's rules.`}
        />
        <div className="flex flex-wrap gap-3">
          {pick("Game to", "target", [11, 15, 16, 21, 25])}
          {pick("A 3 is worth", "three", [2, 3, 4])}
          {pick("Win by", "winBy", [1, 2])}
        </div>
        <table className="w-full text-left tabular-nums">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="py-1 font-normal"></th>
              <th className="py-1 font-normal">Today</th>
              <th className="py-1 font-normal">What if</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, a, b]) => (
              <tr key={label} className="border-t">
                <th className="py-1.5 font-normal">{label}</th>
                <td className="py-1.5">{a}</td>
                <td className={`py-1.5 ${a !== b ? "font-semibold" : ""}`}>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}
