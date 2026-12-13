import type { Clip } from "@/lib/clips"
import { formatDateDisplay } from "@/lib/format"
import { headlineClip } from "@/lib/headlineClips"
import { customNight, customStories } from "@/lib/published"
import type { PooleanState } from "@/lib/types"

export interface TickerItem {
  tag: string
  text: string
  clip?: Clip // a play from that night, for items about the night
}

// The headlines for the scrolling bar: the latest night, then what is coming, then the season. It only reads lines that are
// already written (by hand, or saved by the editor), so visitors and the editor see the same bar.
export function tickerItems(state: PooleanState): TickerItem[] {
  const last = state.games
    .filter((g) => !g.liveInProgress && g.date)
    .map((g) => g.date)
    .sort()
    .at(-1)
  const night = last ? (customNight(last) ?? state.publishedStories?.nights?.[last]) : null
  const list = (key: "going" | "season") => customStories(state, key) ?? state.publishedStories?.[key] ?? []
  const used = new Set<string>() // no clip is used for two headlines
  const nightIds = state.games.filter((g) => g.date === last).map((g) => g.id)
  const lines: { tag: string; text: string; ids?: string[] }[] = [
    ...(night?.quick.length ? night.quick : (night?.full ?? [])).map((text) => ({ tag: formatDateDisplay(last), text, ids: nightIds })),
    ...list("going").map((text) => ({ tag: "Up next", text })),
    ...list("season").map((text) => ({ tag: "Season", text })),
  ]
  // A headline's clip is worked out when the bar first comes to it (finding one ranks every clip of the season, tens of ms on a
  // phone at first paint; 2026-12-13). Each earlier headline's clip is worked out first, in order, so the clips are the same as
  // working them all out at once and none is used twice.
  const clips: (Clip | undefined)[] = []
  const clipAt = (k: number) => {
    for (let j = clips.length; j <= k; j++) clips.push(headlineClip(state, lines[j].text, lines[j].ids, undefined, used))
    return clips[k]
  }
  return lines.map(({ tag, text }, k) => ({
    tag,
    text,
    get clip() {
      return clipAt(k)
    },
  }))
}
