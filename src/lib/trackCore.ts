// The pure part of following a ball or a player: the saved path (time and place, 0..1 of the picture) and where the camera is along it.
// track.ts keeps the picture matching and re-exports these; Poolean's copy of the stats code uses this file on its own.
export interface TrackPoint { t: number; x: number; y: number }

export const sortTrack = (track: TrackPoint[]) => [...track].sort((a, b) => a.t - b.t)

// Where the camera is at time t: straight lines between points, held at the ends.
export function atTime(track: TrackPoint[], t: number): { x: number; y: number } | null {
  if (!track.length) return null
  if (t <= track[0].t) return track[0]
  const last = track[track.length - 1]
  if (t >= last.t) return last
  let i = 1
  while (track[i].t < t) i++
  const a = track[i - 1], b = track[i]
  const k = (t - a.t) / (b.t - a.t)
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

// A few neighbours averaged, so a jittery path turns into a smooth camera.
export function smooth(track: TrackPoint[]): TrackPoint[] {
  return track.map((p, i) => {
    const near = track.slice(Math.max(0, i - 2), i + 3)
    return { t: p.t, x: near.reduce((s, q) => s + q.x, 0) / near.length, y: near.reduce((s, q) => s + q.y, 0) / near.length }
  })
}
