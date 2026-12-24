// Music under the videos people share (asked 2026-12-24; Adam picked royalty-free tracks): the season trailer, the mixtapes and the night
// reels with their story copies. The tracks are CC0, the same files Poolean plays under Season Wrapped and the night story
// (scripts/music, each with its license), so they may go out in a shared video with no credit or fee.
//
// The music goes onto a finished reel without making its picture again, and drops under the commentary while it talks. The file without
// music stays in the bucket, so a new track or mix (MUSIC_STYLE) starts from it.
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const dir = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname)), "music")
export const TRACKS = { trailer: "funked-up.mp3", mixtape: "funked-up.mp3", night: "funky-house.mp3" }
export const MUSIC_STYLE = 1 // in each file's name (-m1.mp4); bump to mix them all again
export const withMusic = (key) => key.replace(/(-m\d+)?\.mp4$/, `-m${MUSIC_STYLE}.mp4`)
export const withoutMusic = (key) => key.replace(/-m\d+\.mp4$/, ".mp4")

const ALONE = -16, UNDER = -21 // LUFS: with nothing else to hear, and between the lines of a reel that talks (its voice is at -16)
const probe = (f, what) => execFileSync("ffprobe", ["-v", "error", ...what, "-of", "csv=p=0", f]).toString().trim()

/** How loud a file is (LUFS), and its highest peak (dBTP). */
export function loudness(file) {
  const said = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"]).stderr.toString()
  const { input_i, input_tp } = JSON.parse(said.slice(said.lastIndexOf("{"), said.lastIndexOf("}") + 1))
  return { lufs: Number(input_i), peak: Number(input_tp) }
}

/** `file` with its track underneath, saved as `out`. The picture is copied as it is. */
export function addMusic(file, out, kind) {
  const track = path.join(dir, TRACKS[kind])
  const secs = Number(probe(file, ["-show_entries", "format=duration"]))
  const talks = probe(file, ["-select_streams", "a", "-show_entries", "stream=index"]) !== ""
  const gain = (talks ? UNDER : ALONE) - loudness(track).lufs
  const stereo = "aformat=sample_rates=48000:channel_layouts=stereo"
  // The files have a moment of silence at each end, a hole when the track comes round again in a reel longer than it is.
  const edge = "silenceremove=start_periods=1:start_threshold=-50dB,areverse"
  const bed = `[1:a]aresample=48000,${stereo},${edge},${edge},aloop=loop=-1:size=2147483647,atrim=0:${secs},volume=${gain.toFixed(2)}dB,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, secs - 2.5).toFixed(2)}:d=2.5[bed]`
  const top = `alimiter=limit=0.8:level=disabled,${stereo}[a]`
  const graph = talks
    ? `${bed};[0:a]aresample=48000,${stereo},apad,atrim=0:${secs},asplit[voice][key];[bed][key]sidechaincompress=threshold=0.02:ratio=3.5:attack=60:release=500[low];[voice][low]amix=inputs=2:normalize=0,${top}`
    : `${bed};[bed]${top}`
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-i", track, "-filter_complex", graph, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-t", String(secs), "-movflags", "+faststart", out])
  if (!fs.existsSync(out)) throw new Error(`no music for ${file}`)
}
