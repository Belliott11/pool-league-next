import type { Game, PooleanState } from "@/lib/types"

// Placing games in a recording by the clock. A phone writes when it started recording into the video file (the "mvhd" box of an MP4 or
// MOV, in seconds since 1904). Live games save when they started and finished (Game.startedAt/endedAt), and each basket when it was
// scored, so a game's place in the recording is just the difference. Exported or edited copies usually lose that time; then the file's
// own date (when it was last written, roughly when recording stopped) less the video's length stands in.

const MAC_EPOCH = Date.UTC(1904, 0, 1)
const CHUNK = 8 * 1024 * 1024 // the box sits near the start or near the end of the file

// The start time written in the bytes of an MP4/MOV, or null. Looks for the movie header box and reads its creation time.
export function mvhdStart(bytes: Uint8Array): number | null {
  for (let i = 4; i + 24 < bytes.length; i++) {
    if (bytes[i] !== 0x6d || bytes[i + 1] !== 0x76 || bytes[i + 2] !== 0x68 || bytes[i + 3] !== 0x64) continue // "mvhd"
    const view = new DataView(bytes.buffer, bytes.byteOffset + i + 4)
    const version = view.getUint8(0)
    const secs = version === 1 ? Number(view.getBigUint64(4)) : view.getUint32(4)
    const ms = MAC_EPOCH + secs * 1000
    if (ms > Date.UTC(2010, 0, 1) && ms < Date.now() + 86_400_000) return ms // a real recording date, not an empty field
  }
  return null
}

// When a recording file started, in ms since 1970: from its header, else its file date less its length. Null when neither is known.
export async function recordingStart(file: File, durationSeconds?: number): Promise<number | null> {
  const read = async (from: number, to: number) => new Uint8Array(await file.slice(Math.max(0, from), Math.min(file.size, to)).arrayBuffer())
  const fromHeader = mvhdStart(await read(0, CHUNK)) ?? (file.size > CHUNK ? mvhdStart(await read(file.size - CHUNK, file.size)) : null)
  if (fromHeader) return fromHeader
  return durationSeconds && file.lastModified ? file.lastModified - durationSeconds * 1000 : null
}

// When the recording a game is in started, in ms since 1970, if known.
export function recordingStartOf(state: PooleanState, game: Game): number | null {
  const master = game.masterVideoId ? state.masterVideos?.find((m) => m.id === game.masterVideoId) : undefined
  const at = game.videoUrl ? game.recordedAt : (master?.recordedAt ?? game.recordedAt)
  return at ? Date.parse(at) : null
}

export type VideoFacts = { duration: number | null; width: number; height: number }

// Reads a video file's length and size in pixels without uploading it. Nulls and zeros if the browser cannot tell within a few seconds.
export function videoFacts(file: File): Promise<VideoFacts> {
  return new Promise((resolve) => {
    const v = document.createElement("video")
    const url = URL.createObjectURL(file)
    const done = (f: VideoFacts) => (clearTimeout(timer), URL.revokeObjectURL(url), resolve(f))
    const timer = setTimeout(() => done({ duration: null, width: 0, height: 0 }), 8000)
    v.preload = "metadata"
    v.onloadedmetadata = () => done({ duration: Number.isFinite(v.duration) ? v.duration : null, width: v.videoWidth, height: v.videoHeight })
    v.onerror = () => done({ duration: null, width: 0, height: 0 })
    v.src = url
  })
}

/** Whether a video file is marked as HDR (its color box, "nclx" in an MP4 and "nclc" in a phone's MOV, names one of the two HDR curves). Browsers and clips show those washed out. */
export function hdrIn(bytes: Uint8Array): boolean {
  for (let i = 0; i + 8 < bytes.length; i++) {
    if (bytes[i] !== 0x6e || bytes[i + 1] !== 0x63 || bytes[i + 2] !== 0x6c || (bytes[i + 3] !== 0x78 && bytes[i + 3] !== 0x63)) continue
    const curve = (bytes[i + 6] << 8) | bytes[i + 7]
    if (curve === 18 || curve === 16) return true
  }
  return false
}
export async function recordingIsHdr(file: File): Promise<boolean> {
  const read = async (from: number, to: number) => hdrIn(new Uint8Array(await file.slice(from, to).arrayBuffer()))
  return (await read(0, Math.min(CHUNK, file.size))) || (file.size > CHUNK && (await read(file.size - CHUNK, file.size)))
}

const FULL_LINES = 1080
const THIN = 4e6 / (1920 * 1080) // bits a second for each pixel: an iPhone original keeps about twice this, a shrunk copy a quarter to a half

// Whether a picked recording looks shrunk by the phone: too little kept a second for its size. "low" is an original filmed under 1080 lines.
// Every summer 2026 recording arrived as 1280x720 at about 1 Mbps, and no clip can be sharper than its recording. Null when unknown.
export function recordingQuality(f: VideoFacts & { size: number }): { kind: "good" | "shrunk" | "low"; lines: number; mbps: number } | null {
  if (!f.duration || !f.width || !f.height) return null
  const bits = (f.size * 8) / f.duration
  const lines = Math.min(f.width, f.height)
  const kind = bits / (f.width * f.height) < THIN ? "shrunk" : lines < FULL_LINES ? "low" : "good"
  return { kind, lines, mbps: Math.round(bits / 1e5) / 10 }
}

const BEFORE = 20 // seconds of run-up kept before a game's first moment
const AFTER = 10 // and after its last

// Fills in where each live-scored game in a recording starts and ends, for games that have saved times and no place typed by hand.
// `inRecording` picks the games that share the recording.
export function placeGames(state: PooleanState, inRecording: (g: Game) => boolean, startMs: number, durationSeconds: number): { state: PooleanState; placed: number } {
  let placed = 0
  const games = state.games.map((g) => {
    if (!inRecording(g) || !g.startedAt || g.videoStart) return g
    const start = (Date.parse(g.startedAt) - startMs) / 1000 - BEFORE
    const end = g.endedAt ? (Date.parse(g.endedAt) - startMs) / 1000 + AFTER : undefined
    if (!(start > -BEFORE && start < durationSeconds)) return g // the game was not during this recording
    placed++
    return { ...g, videoStart: Math.max(0, Math.round(start)), ...(end !== undefined ? { videoEnd: Math.min(durationSeconds, Math.round(end)) } : {}) }
  })
  return { state: placed ? { ...state, games } : state, placed }
}
