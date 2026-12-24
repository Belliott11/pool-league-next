import cuts from "@/data/clip-cuts.json"
import { CUT_LEAD, CUT_TAIL, clipSource, cutKey, cutWindow, viaCache } from "@/lib/clipCuts"

// Where the film viewer plays a play from. A play has its own short cut (the same stretch as a clip, 5 s before to 6 s after), or sits
// inside another play's, the moment in it. `npm run cut-clips` cuts every filmed shot and turnover that has neither (asked 2026-12-24,
// AdamMirmina/poolean#276), so the viewer does not open a 150 to 280 MB recording for it. Poolean's src/lib/filmSource.ts has the same rule.

const BEFORE = 2 // a cut that holds the play has at least this much of the run-up
const AFTER = 1 // and this much of what followed

const sameStretch = (a: string, b: string) => a.split("|f")[0] === b.split("|f")[0]

/** The cut (its key) that shows the most of the play at `t` in the recording `file`, or null when none holds it. A cut with a camera in it
 *  is zoomed in on its own play, so it only holds the play it was made for (the same stretch), never a neighbour. */
export function heldBy(file: string, t: number, keys: Iterable<string>): string | null {
  const own = cutKey(file, cutWindow({ time: t }))
  let best: { key: string; score: number } | null = null
  for (const key of keys) {
    const [f, from, to, camera] = key.split("|")
    if (f !== file || (camera && !sameStretch(key, own))) continue
    if (Number(from) > t - BEFORE || Number(to) < t + AFTER) continue
    const score = Math.min(t - Number(from), CUT_LEAD) + Math.min(Number(to) - t, CUT_TAIL)
    if (!best || score > best.score) best = { key, score }
  }
  return best?.key ?? null
}

export const fileOf = (url: string) => url.split(/[?#]/)[0].split("/").pop() ?? ""

/** Which of these plays (video times) go in the cutting plan beside the clips' cuts (`planned`): those no cut holds, and those already cut
 *  for the film viewer, so a later run keeps them and their pictures. */
export function filmCuts(url: string, times: number[], planned: string[], listed: Record<string, string> = cuts): number[] {
  const known = new Set([...planned, ...Object.keys(listed)])
  const out: number[] = []
  for (const t of [...new Set(times)].sort((a, b) => a - b)) {
    const key = cutKey(url, cutWindow({ time: t }))
    if (planned.some((k) => sameStretch(k, key))) continue // a clip's own cut, made with the clips
    if (!listed[key] && heldBy(fileOf(url), t, known)) continue
    known.add(key)
    out.push(t)
  }
  return out
}

/** What the film viewer opens, and the recording time its first frame is at. */
export function filmSource(url: string, t: number, listed: Record<string, string> = cuts): { src: string; offset: number; cut: boolean } {
  const key = heldBy(fileOf(url), t, Object.keys(listed))
  if (!key) return clipSource(url, { time: t })
  return { src: viaCache(`${new URL(url).origin}/${listed[key]}`), offset: Number(key.split("|")[1]), cut: true }
}
