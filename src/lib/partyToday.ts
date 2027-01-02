import { challengeScore, type Challenge, type Score } from "@/lib/challengeCore"
import { today } from "@/lib/fantasy"
import { focusDef, type FocusDef, type Pick } from "@/lib/focus"
import { gameplan } from "@/lib/gameplan"
import { nightsOf } from "@/lib/nightReport"
import { standing, type OwnCalls } from "@/lib/ownPlan"
import type { PooleanState } from "@/lib/types"

// The party day card (asked 2027-01-02): on the day of a party, what you set yourself for it in one place. Your one thing (focus.ts), your
// challenges, the ones against somebody coming first, and who is coming that you have not made a call on (ownPlan.ts). All of it is
// somewhere else too; on the night nobody goes looking on three pages.
export const MAX_SHOWN = 3
export interface PartyToday {
  focus: FocusDef | null
  challenges: { c: Challenge; rival: string; s: Score; here: boolean }[] // at most MAX_SHOWN
  more: number // challenges left out
  toCall: string[] // coming, with a plan to check, and no call yet
  called: number
}

export function partyToday(state: PooleanState, me: string, o: { coming: string[]; picks: Pick[]; calls: OwnCalls; challenges: Challenge[]; name: (id: string) => string; day?: string }): PartyToday {
  const day = o.day ?? today()
  const here = new Set(o.coming)
  const mine = o.challenges
    .filter((c) => c.status === "accepted" && (c.from === me || c.to === me))
    .map((c) => ({ c, rival: c.from === me ? c.to : c.from, s: challengeScore(state, c, o.name, day) }))
    .filter((x) => !x.s.final)
    .map((x) => ({ ...x, here: here.has(x.rival) }))
    .sort((a, b) => Number(b.here) - Number(a.here) || a.c.at.localeCompare(b.c.at))
  const nights = nightsOf(state, me)
  const others = [...here].filter((id) => id !== me && gameplan(state, id, me) !== null)
  const toCall = others.filter((id) => !standing(o.calls, me, id, nights))
  return { focus: focusDef(o.picks.at(-1)?.key ?? ""), challenges: mine.slice(0, MAX_SHOWN), more: Math.max(0, mine.length - MAX_SHOWN), toCall, called: others.length - toCall.length }
}
