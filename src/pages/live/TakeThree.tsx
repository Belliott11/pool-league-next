import { liveThree } from "@/lib/takeThree"
import { TEAM } from "@/lib/teamColors"
import type { Game, PooleanState } from "@/lib/types"

// "Take the 3?" late in a live game (takeThree.ts): for each team with the ball, the share of 3s that has to go in to beat a 2 at
// this score, against how often its players make them. Hidden until a team is close to the target.
const pct = (x: number) => `${Math.round(x * 100)}%`

export function TakeThree({ state, game }: { state: PooleanState; game: Game }) {
  const calls = liveThree(state, game)
  if (!calls) return null
  const verdict = { "3": "take the 3", "2": "take the 2", either: "either one" } as const
  return (
    <section aria-label="Take the 3?" className="rounded-lg border p-3 text-sm">
      <h3 className="font-semibold">Take the 3?</h3>
      <ul className="mt-1 flex flex-col gap-1">
        {calls.map((c) => (
          <li key={c.team}>
            <span className={`font-semibold ${TEAM[c.team].text}`}>Team {c.team}</span> with the ball: a 3 beats a 2 here if it goes in{" "}
            {pct(c.need)} of the time. They make {pct(c.makes)}, so <span className="font-semibold">{verdict[c.call]}</span>.
          </li>
        ))}
      </ul>
    </section>
  )
}
