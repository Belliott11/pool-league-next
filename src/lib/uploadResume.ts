// A recording upload that stopped part way carries on when the same video is picked again (2026-12-30). An original is several gigabytes,
// which on a home connection is half an hour; before this, a dropped signal or a closed page threw all of it away. The parts already sent
// wait in the bucket for a week, and the phone remembers which upload they belong to.
export interface StoppedUpload {
  gameId: string
  name: string
  size: number
  key: string
  uploadId: string
  publicUrl: string
  partBytes: number
  done: number // whole parts sent, in order
  at: number
}

const KEY = "pooleanStoppedUpload"
const KEEP_MS = 6 * 86_400_000 // Cloudflare drops unfinished uploads after 7 days

export function loadStopped(now = Date.now()): StoppedUpload | null {
  try {
    const u = JSON.parse(localStorage.getItem(KEY) ?? "null") as StoppedUpload | null
    return u && u.uploadId && now - u.at < KEEP_MS ? u : null
  } catch {
    return null
  }
}
export function saveStopped(u: StoppedUpload | null) {
  try {
    if (u) localStorage.setItem(KEY, JSON.stringify(u))
    else localStorage.removeItem(KEY)
  } catch {
    /* it just cannot carry on later */
  }
}
export const sameFile = (u: StoppedUpload | null, file: { name: string; size: number }, gameId: string, partBytes: number) =>
  !!u && u.gameId === gameId && u.name === file.name && u.size === file.size && u.partBytes === partBytes && u.done > 0
export const shareDone = (u: StoppedUpload) => Math.min(1, (u.done * u.partBytes) / u.size)
