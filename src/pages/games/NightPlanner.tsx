import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { planNight, TARGETS, targetToFit } from "@/lib/nightPlan"
import type { PooleanState } from "@/lib/types"

// How many games fit before the night ends (nightPlan.ts), from how long the league's games have taken.
const clock = (hm: string) => {
  const [h, m] = hm.split(":").map(Number)
  return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}
const minutesUntil = (hm: string, now = new Date()) => {
  const [h, m] = hm.split(":").map(Number)
  const end = new Date(now)
  end.setHours(h, m, 0, 0)
  return (end.getTime() - now.getTime()) / 60000
}

export function NightPlanner({ state }: { state: PooleanState }) {
  const [until, setUntil] = useState("21:00")
  const [target, setTarget] = useState(21)
  const [wanted, setWanted] = useState(6)
  const left = minutesUntil(until)
  const plan = planNight(state, target, left)
  if (!planNight(state, 21, 60)) return null
  const fit = targetToFit(state, wanted, left)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">How many games fit?</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Finish by</span>
            <Input type="time" value={until} onChange={(e) => setUntil(e.target.value || "21:00")} className="h-11 w-32" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Game to</span>
            <select value={target} onChange={(e) => setTarget(Number(e.target.value))} className="h-11 rounded-md border bg-background px-2">
              {TARGETS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
        {plan && left > 0 ? (
          <p>
            A game to {target} takes about {Math.round(plan.perGame)} minutes, with about {Math.max(1, Math.round(plan.gap))} between games. Before{" "}
            {clock(until)}, <span className="font-semibold">{plan.games} {plan.games === 1 ? "game fits" : "games fit"}</span>.
          </p>
        ) : (
          <p className="text-muted-foreground">{clock(until)} has passed. Pick a later time.</p>
        )}
        {left > 0 && (
          <label className="flex flex-wrap items-center gap-2">
            <span>To fit</span>
            <Input type="number" min={1} max={20} value={wanted} onChange={(e) => setWanted(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className="h-11 w-20" aria-label="Games wanted" />
            <span>{fit ? <>games, play to <span className="font-semibold">{fit}</span>.</> : "games, even a game to 11 runs past the time."}</span>
          </label>
        )}
        <p className="text-xs text-muted-foreground">From {plan?.measured ?? 0} games with a known length.</p>
      </CardContent>
    </Card>
  )
}
