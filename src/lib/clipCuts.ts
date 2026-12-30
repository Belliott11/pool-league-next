import cuts from "@/data/clip-cuts.json"
import loops from "@/data/clip-loops.json"
import views from "@/data/viewing-copies.json"
import { atTime, smooth, sortTrack, type TrackPoint } from "@/lib/trackCore"

// Short files cut from the game recordings, one per clip, so a clip loads a few hundred KB instead of a 150 to 280 MB recording.
// `npm run cut-clips` makes them (scripts/cut-clips.mjs) and lists them in src/data/clip-cuts.json. A clip with no cut, or one an editor
// has trimmed differently since, plays from the full recording as before.
//
// A clip with a follow path (the ball or a player, set in the clip editor) is cut with the follow camera already in the picture: zoomed
// and panned along the path, so every player (the tiles, a tap with sound, share links, the trailer) shows the followed version. Its key
// carries a tag of the path and zoom, so changing the follow cuts it again; until then it plays from the recording with the camera
// following in the browser.

export const CUT_LEAD = 5 // seconds before the play a cut starts (a tile plays from here; a backdrop from 3 before)
export const CUT_TAIL = 6 // and after it, when the editor did not set an end

const r2 = (n: number) => Math.round(n * 100) / 100

// The stretch of the recording a clip's cut holds.
export const cutWindow = (c: { time: number; from?: number; to?: number }) => ({ start: r2(Math.max(0, c.from ?? c.time - CUT_LEAD)), end: r2(c.to ?? c.time + CUT_TAIL) })

// The recording's file name and the stretch, which is how a cut is found again.
export const cutKey = (url: string, w: { start: number; end: number }) => `${url.split(/[?#]/)[0].split("/").pop()}|${w.start}|${w.end}`

export const DEFAULT_ZOOM = 2 // the follow camera's zoom when the editor did not set one (as ClipBackdrop)

// The follow camera for a clip, or null. The zoom is the editor's frame zoom; under 1.05 there is nothing to follow with.
export function followOf(c: { track?: TrackPoint[]; frame?: { z: number } }): { track: TrackPoint[]; zoom: number } | null {
  if (!c.track?.length) return null
  const zoom = Math.round((c.frame?.z ?? DEFAULT_ZOOM) * 100) / 100
  return zoom >= 1.05 ? { track: sortTrack(c.track), zoom } : null
}

// The camera a clip is cut with: its follow path, else the editor's crop held still (a one-point path), or null. Before 2026-12-10 a crop
// without a follow was never cut into the file: the site zoomed it only on tiles under 640 px, Poolean never did, and the vertical videos
// used a fixed 80% of the height (Ben: "make sure all my proper zooms occur especially on vertical videos"). With a camera the crop is in
// the cut, its picture, its vertical video and the reels, and `followed` tells every player not to crop it again.
export function cameraOf(c: { time: number; track?: TrackPoint[]; frame?: { z: number; x?: number; y?: number } }): { track: TrackPoint[]; zoom: number } | null {
  const f = followOf(c)
  if (f) return f
  const fr = c.frame
  if (!fr || typeof fr.x !== "number") return null
  const zoom = Math.round(fr.z * 100) / 100
  return zoom >= 1.05 ? { track: [{ t: c.time, x: fr.x, y: typeof fr.y === "number" ? fr.y : 0.5 }], zoom } : null
}

// A clip shown behind a tall card (Season Wrapped, the night story) is a wide picture under a portrait window. "cover" fills the window and
// throws away the sides, which is only safe when the follow camera is already in the picture and keeps the ball in the middle; any other clip
// shows whole ("contain", over its own blurred picture), so the ball and the basket can never leave the screen (Adam, 2026-12-20, Season
// Wrapped: "the camera doesn't do a good enough job of following the ball all the way into the basket the ball ends up going off screen").
export const SOURCE_ASPECT = 16 / 9 // the recordings' shape, and so the cuts'
export const CARD_ASPECT = 0.8 // a Wrapped card: about 360 wide by 450 tall
const FOLLOW_SLACK = 0.5 // seconds the path may stop short of the logged moment
const SEE_BEFORE = 2 // seconds of the approach that must stay in the window
const KEEP_INSIDE = 0.8 // the ball stays inside this share of the half-window, so it is never at the edge

/** True when the follow camera holds the ball inside a window of `aspect` (width over height) from the approach to the basket. The path
 *  has to reach the logged moment, and at every saved point from SEE_BEFORE seconds before it the ball sits, in the cut's own picture
 *  (the zoomed window; its width is 1/zoom of the recording's), within the middle of what the window shows. */
export function ballStaysInView(c: { time: number; track?: TrackPoint[]; frame?: { z: number } }, aspect = CARD_ASPECT): boolean {
  const f = followOf(c)
  if (!f) return false
  const last = f.track[f.track.length - 1]
  if (last.t < c.time - FOLLOW_SLACK) return false
  const half = Math.min(1, aspect / SOURCE_ASPECT) / 2
  const camera = smooth(f.track)
  for (const p of f.track) {
    if (p.t < c.time - SEE_BEFORE) continue
    const cam = atTime(camera, p.t)!
    if (Math.abs(p.x - cam.x) * f.zoom > half * KEEP_INSIDE) return false
  }
  return true
}

/** How a clip fills a tall backdrop: "cover" only for a cut that has the follow camera in it and keeps the ball in the window. */
export function backdropFit(c: { time: number; track?: TrackPoint[]; frame?: { z: number } }, followed: boolean, aspect = CARD_ASPECT): "cover" | "contain" {
  return followed && ballStaysInView(c, aspect) ? "cover" : "contain"
}

// A short tag for a follow path and zoom, so a cut is made again when either changes.
export function followTag(f: { track: TrackPoint[]; zoom: number }): string {
  let h = 0x811c9dc5
  const text = `${f.zoom}|${f.track.map((p) => `${p.t.toFixed(2)},${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(";")}`
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return h.toString(36)
}

// The key a clip's cut is listed under: the recording and stretch, plus the follow tag for a followed clip.
export function clipCutKey(url: string, c: { time: number; from?: number; to?: number; track?: TrackPoint[]; frame?: { z: number; x?: number; y?: number } }): string {
  const f = cameraOf(c)
  return cutKey(url, cutWindow(c)) + (f ? `|f${followTag(f)}` : "")
}

// The camera's path through a cut, for scripts/cut-clips.mjs: cut time (0 at the cut's start) and place (0..1 of the picture), every
// 0.2 s, smoothed the same way as the camera in the browser.
export function cutPath(c: { time: number; from?: number; to?: number; track?: TrackPoint[]; frame?: { z: number; x?: number; y?: number } }, w = cutWindow(c)): { zoom: number; path: TrackPoint[] } | null {
  const f = cameraOf(c)
  if (!f) return null
  const sm = smooth(f.track)
  const path: TrackPoint[] = []
  for (let t = w.start; t <= w.end + 1e-6; t += 0.2) {
    const p = atTime(sm, t)!
    path.push({ t: r2(t - w.start), x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 })
  }
  return { zoom: f.zoom, path }
}

// The stretch a reel (the season trailer, a player's mixtape) shows of a play: at least REEL_LEAD before the logged moment and REEL_TAIL
// after it, or REEL_PAST past the editor's own end, whichever is later. The editor's trim is often tight (set while placing a follow,
// or the default 4 s after the moment), which cut plays off before the basket in the reels; the clip itself keeps the trim.
export const REEL_LEAD = 3
export const REEL_TAIL = 5
export const REEL_PAST = 1.5
export const reelWindow = (c: { time: number; from?: number; to?: number }) => {
  const w = cutWindow(c)
  return { start: r2(Math.max(0, Math.min(w.start, c.time - REEL_LEAD))), end: r2(Math.max(w.end + REEL_PAST, c.time + REEL_TAIL)) }
}

const table = cuts as Record<string, string>

// The video bucket's own public address (r2.dev: rate-limited, never cached) and the same files through poolean.net/v/, which Adam's Worker
// keeps in Cloudflare's edge cache (AdamMirmina/poolean#100, 2026-12-09). Anything played is asked for through the cache; keys and the
// addresses saved in the league data keep the bucket's own address.
export const VIDEO_BUCKET = "https://pub-fe959ca0159c462e9b4e69082ac20db5.r2.dev"
export const VIDEO_CACHED = "https://poolean.net/v"

// The address a whole recording is watched at: its lighter copy when the nightly run has made one (scripts/viewing-copies.mjs: an iPhone
// original is too heavy to stream and many browsers cannot play it), else the recording. Same times on both. Clips are cut from the original.
export function viewingUrl(url: string, copies: Record<string, { file: string | null }> = views as Record<string, { file: string | null }>): string {
  if (!url.startsWith(VIDEO_BUCKET + "/")) return url
  const [bare, hash] = url.split("#")
  const file = copies[bare.split("?")[0].slice(VIDEO_BUCKET.length + 1)]?.file
  return file ? `${VIDEO_BUCKET}/${file}${hash ? `#${hash}` : ""}` : url
}
export function viaCache(url: string): string {
  return url.startsWith(VIDEO_BUCKET + "/") ? VIDEO_CACHED + url.slice(VIDEO_BUCKET.length) : url
}

// Where to play a clip from: its cut when there is one (with `offset`, the recording time the cut's first frame is at), else the recording.
// Times in the recording become times in the cut by taking away `offset` (callers keep the result at 0 or more: the stretch is rounded).
// `followed`: the cut already has the follow camera in it, so nothing should crop or pan it again.
// `loop`: the cut's light copy (480 lines, about a third of the size, src/data/clip-loops.json; 2026-12-13) for a small silent loop,
// with the same times as the cut; null when it has none yet.
export function clipSource(
  url: string,
  clip: { time: number; from?: number; to?: number; track?: TrackPoint[]; frame?: { z: number; x?: number; y?: number } },
  loopTable: Record<string, string> = loops as Record<string, string>,
): { src: string; offset: number; cut: boolean; followed: boolean; loop: string | null } {
  const bare = url.split("#")[0]
  const w = cutWindow(clip)
  const key = clipCutKey(url, clip)
  const path = table[key]
  if (!path) return { src: viaCache(viewingUrl(bare)), offset: 0, cut: false, followed: false, loop: null }
  try {
    const origin = new URL(bare).origin
    const loop = loopTable[key]
    return { src: viaCache(`${origin}/${path}`), offset: w.start, cut: true, followed: key.includes("|f"), loop: loop ? viaCache(`${origin}/${loop}`) : null }
  } catch {
    return { src: viaCache(viewingUrl(bare)), offset: 0, cut: false, followed: false, loop: null }
  }
}
