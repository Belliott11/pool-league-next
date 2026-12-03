// The parts of game videos that only read a link and the league data (no cloud client), so Poolean's copy of the stats code can use them:
// which links are direct video files, and which recording a game plays. video.ts keeps the uploading and re-exports these.
import type { Game, MasterVideo, PooleanState } from "./types"

export const BUCKET = "game-videos"
export const PUBLIC_MARKER = `/storage/v1/object/public/${BUCKET}/`

export function videoPathFromUrl(url: string): string | null {
  const i = url.indexOf(PUBLIC_MARKER)
  if (i < 0) return null
  const p = decodeURIComponent(url.slice(i + PUBLIC_MARKER.length).split(/[?#]/)[0])
  return p || null
}

export function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)$/i.test(url.split(/[?#]/)[0]) || videoPathFromUrl(url) !== null
}

// The master (whole-night) recording a game belongs to, if any.
export const masterOf = (state: PooleanState, game: Game): MasterVideo | undefined =>
  game.masterVideoId ? state.masterVideos?.find((m) => m.id === game.masterVideoId) : undefined

// The video a game plays: its own, or its master recording's.
export const gameVideoUrl = (state: PooleanState, game: Game): string => game.videoUrl || masterOf(state, game)?.url || ""
