import { Button } from "@/components/ui/button"
import { TEAM } from "@/lib/teamColors"

// "Came away empty" for each team on the live screens: a miss the other team got, or a turnover. With these tapped, the live odds know
// who has the ball (liveTrips.ts). Optional: without them the odds follow the score alone, as before.
export function EmptyTrips({ onTap, disabled }: { onTap: (team: "A" | "B", kind: "miss" | "turnover") => void; disabled?: boolean }) {
  return (
    <section aria-label="Trips with no basket" className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-3">
        {(["A", "B"] as const).map((t) => (
          <div key={t} className="grid grid-cols-2 gap-1.5">
            <Button variant="outline" className={`h-11 ${TEAM[t].text}`} disabled={disabled} onClick={() => onTap(t, "miss")} aria-label={`Team ${t} missed`}>
              Missed
            </Button>
            <Button variant="outline" className={`h-11 ${TEAM[t].text}`} disabled={disabled} onClick={() => onTap(t, "turnover")} aria-label={`Team ${t} turned it over`}>
              Turnover
            </Button>
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-muted-foreground">Tap when a team comes away with nothing, so the odds know who has the ball.</p>
    </section>
  )
}
