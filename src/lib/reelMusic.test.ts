import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { expect, it } from "vitest"
import mixtapes from "@/data/mixtapes.json"
import nights from "@/data/night-reels.json"
import trailer from "@/data/trailer.json"
// @ts-expect-error a plain script with no types
import { TRACKS, addMusic, loudness, withMusic, withoutMusic } from "../../scripts/reel-music.mjs"

const dir = path.resolve("scripts/music")

it("every track is the file its CC0 license was read for", () => {
  for (const f of new Set(Object.values(TRACKS as Record<string, string>))) {
    const license = fs.readFileSync(path.join(dir, f.replace(".mp3", ".license.txt")), "utf8")
    expect(license).toContain("CC0 1.0")
    expect(license).toContain(createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex"))
  }
})

it("a reel's name says it has music, and leads back to the file without", () => {
  expect(withMusic("clips/a-v.mp4")).toBe("clips/a-v-m1.mp4")
  expect(withMusic(withMusic("clips/a.mp4"))).toBe("clips/a-m1.mp4")
  expect(withoutMusic("clips/a-m1.mp4")).toBe("clips/a.mp4")
})

it("a reel listed with music has a file with music", () => {
  type Reel = { file: string; vertical?: string; music?: boolean }
  for (const r of [trailer, ...Object.values(mixtapes), ...Object.values(nights)] as Reel[])
    for (const f of [r.file, r.vertical]) if (f) expect(/-m\d+\.mp4$/.test(f)).toBe(!!r.music)
})

const has = (() => { try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true } catch { return false } })()
it.skipIf(!has)("music covers the whole reel, the picture is untouched, and it drops under a voice", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "reel-music-"))
  const ff = (...a: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]).toString()
  const at = (f: string) => path.join(tmp, f)
  const video = ["-f", "lavfi", "-i", "color=c=navy:s=64x36:r=10:d=80"]
  ff(...video, at("silent.mp4"))
  // A tone from 20 s to 40 s stands in for the commentary.
  ff(...video, "-f", "lavfi", "-i", "sine=f=3000:d=80", "-af", "volume='if(between(t,20,40),1.5,0)':eval=frame", "-c:a", "aac", at("talk.mp4"))
  addMusic(at("silent.mp4"), at("silent-m.mp4"), "trailer")
  addMusic(at("talk.mp4"), at("talk-m.mp4"), "night")
  const picture = (f: string) => ff("-i", at(f), "-map", "0:v", "-c", "copy", "-f", "md5", "-")
  expect(picture("silent-m.mp4")).toBe(picture("silent.mp4"))
  // Longer than the track (66 s), so it comes round: no hole anywhere before the fade.
  const holes = execFileSync("sh", ["-c", `ffmpeg -hide_banner -nostats -ss 1 -t 75 -i "$1" -af silencedetect=n=-45dB:d=0.03 -f null - 2>&1 | grep -c silence_start || true`, "sh", at("silent-m.mp4")]).toString().trim()
  expect(holes).toBe("0")
  expect(Math.abs(loudness(at("silent-m.mp4")).lufs + 16)).toBeLessThan(1.5)
  // Under the tone's pitch, only the music is left.
  const low = (from: number) => { ff("-ss", String(from), "-t", "12", "-i", at("talk-m.mp4"), "-vn", "-af", "lowpass=f=600:p=2,lowpass=f=600:p=2", at("low.wav")); return loudness(at("low.wav")).lufs }
  expect(low(5) - low(25)).toBeGreaterThan(5)
  for (const f of ["silent-m.mp4", "talk-m.mp4"]) expect(loudness(at(f)).peak).toBeLessThan(-0.5)
}, 60000)
