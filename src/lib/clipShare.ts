import { SITE } from "@/lib/site"
import shares from "@/data/clip-shares.json"
import posters from "@/data/clip-posters.json"
import { gameClips, type Clip } from "@/lib/clips"
import { cutKey, cutWindow, VIDEO_CACHED } from "@/lib/clipCuts"
import type { PooleanState } from "@/lib/types"
import { gameVideoUrl, isDirectVideoUrl } from "@/lib/videoUrl"

// Links to one play, to send around. Each cut clip (clipCuts.ts) gets a short id from its cut key. `npm run cut-clips` also saves a
// picture of the play and lists the clip in src/data/clip-shares.json, and the build turns each entry into a small page at
// clip/<id>.html (vite.config.ts) with the title and picture a group chat shows, which sends the visitor on to the clip on the site.
// A clip not in the list still has a link, straight to the site, just without the preview.

export interface Share {
  key: string // the cut key
  title: string // "Dunk, Ben"
  poster: string // the picture's path in the video bucket
  vertical?: string // a 9:16 video of the play with a caption, for Instagram stories and reels (cut-clips makes it when it knows where the play is)
}

const table = shares as Record<string, Share>

// FNV-1a: a short id that is the same every time for the same clip (and the same in scripts/cut-clips.mjs, which gets it from here).
export function clipId(key: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}

export const clipIdOf = (state: PooleanState, c: Clip): string | null => {
  const g = state.games.find((x) => x.id === c.gameId)
  const url = g ? gameVideoUrl(state, g) : ""
  return isDirectVideoUrl(url) ? clipId(cutKey(url, cutWindow(c))) : null
}

// The clip a link names, searched for among every game's clips.
export function clipById(state: PooleanState, id: string): Clip | null {
  for (const g of state.games) for (const c of gameClips(state, g)) if (clipIdOf(state, c) === id) return c
  return null
}

// The link to send: its preview page when the clip has one, else the site's own page for it.
export function shareLink(id: string): string {
  return table[id] ? `${SITE}clip/${id}.html` : `${SITE}#/games/clip/${id}`
}

// The picture of the play that npm run cut-clips saved (about 80 KB), for a clip that has one: shown in place of loading the clip itself
// just to grab a frame, which costs a large part of the 1.2 MB file. Same moment and framing as that frame.
export const VIDEO_HOST = VIDEO_CACHED // the video bucket through the edge cache (clipCuts.ts; see vite.config.ts)
export function posterOf(state: PooleanState, c: Clip): string | null {
  const id = clipIdOf(state, c)
  // A clip that is not shared (a still, or one that goes badly for someone) still has its picture, in clip-posters.json.
  const p = id ? table[id]?.poster ?? (posters as Record<string, { poster: string }>)[id]?.poster : null
  return p ? `${VIDEO_HOST}/${p}` : null
}

// The vertical video of a play, when cut-clips made one.
export function verticalOf(id: string): string | null {
  const v = table[id]?.vertical
  return v ? `${VIDEO_HOST}/${v}` : null
}
