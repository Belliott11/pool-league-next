// A lighter copy of each original recording for watching (2026-12-30). An iPhone original is about 90 MB a minute, and many browsers
// cannot play the way it is packed (HEVC) or show its colors (HDR). Clips are still cut from the original; whole games play from the copy:
// H.264, at most 1080 lines, at most 4 Mbps, normal colors, the same times. Listed in src/data/viewing-copies.json by the recording's path
// in the bucket; a recording that is already light (every summer 2026 one) is listed with no file and plays as it is.
//
// Run nightly before cut-clips (.github/workflows/cut-clips.yml) with CLOUDFLARE_API_TOKEN. `--check` sends a made-up 1-minute video the
// whole way up in parts, reads it back and deletes it: it proves big uploads work before there is an original to lose a night over.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
const LIST = path.join(root, "src/data/viewing-copies.json")
const BUCKET = process.env.CLIP_BUCKET || "pooleanintel"
const PUBLIC = "https://pub-fe959ca0159c462e9b4e69082ac20db5.r2.dev"
const COPY_STYLE = 1 // in each copy's name; bump to make them again
const LIGHT = 5e6 // bits a second a phone streams happily

/** What a recording is: how it is packed, its size in lines, frames a second, bits a second and length. */
export function facts(src) {
  const d = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,pix_fmt,width,height,avg_frame_rate,color_transfer:format=duration,bit_rate", "-of", "json", src]).toString())
  const s = d.streams[0]
  const [n, m] = String(s.avg_frame_rate).split("/").map(Number)
  return { codec: s.codec_name, pix: s.pix_fmt, lines: Math.min(s.width, s.height), fps: m ? n / m : 30, hdr: s.color_transfer === "arib-std-b67" || s.color_transfer === "smpte2084", bits: Number(d.format.bit_rate) || 0, secs: Number(d.format.duration) }
}
export const isLight = (f) => f.codec === "h264" && f.pix === "yuv420p" && !f.hdr && f.lines <= 1080 && f.bits <= LIGHT

/** Makes the copy and checks it runs as long as the recording, so every saved time holds on it. */
export function makeCopy(src, out, f = facts(src)) {
  const size = "scale=w='if(gt(iw,ih),-2,min(1080,iw))':h='if(gt(iw,ih),min(1080,ih),-2)'"
  const normal = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv"
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-map", "0:v:0", "-map", "0:a:0?", "-vf", [size, ...(f.hdr ? [normal] : []), "format=yuv420p"].join(","),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-maxrate", "4000k", "-bufsize", "8000k", "-force_key_frames", "expr:gte(t,n_forced*2)", "-fps_mode", "vfr", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out], { stdio: ["ignore", "inherit", "inherit"] })
  const made = facts(out)
  if (Math.abs(made.secs - f.secs) > 0.5) throw new Error(`the copy runs ${made.secs} s, the recording ${f.secs} s`)
  return made
}

const curl = (args) => execFileSync("curl", ["-sS", "--fail-with-body", "--retry", "3", ...args], { maxBuffer: 1 << 26 }).toString()

// Big files go up through the bucket's S3 door, in parts: Cloudflare's own API refuses anything over about 300 MB. Its two keys come from the same
// token: the token's id, and the SHA-256 of its value. The AWS command line is already on GitHub's machines.
function s3() {
  const token = process.env.CLOUDFLARE_API_TOKEN
  if (!token) throw new Error("CLOUDFLARE_API_TOKEN is not set")
  const api = (p) => JSON.parse(execFileSync("curl", ["-sS", "-K", "-", `https://api.cloudflare.com/client/v4${p}`], { input: `header = "Authorization: Bearer ${token}"` }).toString())
  const accounts = api("/accounts").result ?? []
  if (accounts.length !== 1) throw new Error(`the token sees ${accounts.length} accounts`)
  const account = accounts[0].id
  const id = api("/user/tokens/verify").result?.id ?? api(`/accounts/${account}/tokens/verify`).result?.id
  if (!id) throw new Error("could not read the token's id")
  const env = { ...process.env, AWS_ACCESS_KEY_ID: id, AWS_SECRET_ACCESS_KEY: createHash("sha256").update(token).digest("hex"), AWS_DEFAULT_REGION: "auto", AWS_REQUEST_CHECKSUM_CALCULATION: "when_required", AWS_RESPONSE_CHECKSUM_VALIDATION: "when_required" }
  return (...args) => execFileSync("aws", ["s3", ...args, "--only-show-errors", "--endpoint-url", `https://${account}.r2.cloudflarestorage.com`], { env, stdio: "inherit" })
}
function send(aws, file, key) {
  aws("cp", file, `s3://${BUCKET}/${key}`, "--content-type", "video/mp4")
  const size = Number(/content-length: (\d+)/i.exec(curl(["-I", `${PUBLIC}/${key}`]))?.[1])
  if (size !== fs.statSync(file).size) throw new Error(`${key}: the public link serves ${size} bytes, not ${fs.statSync(file).size}`)
}

function main() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "viewing-"))
  if (process.argv.includes("--check")) {
    const file = path.join(work, "check.mp4"), key = `views/check-${Date.now()}.mp4`
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=60", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p", file])
    const aws = s3()
    send(aws, file, key)
    aws("rm", `s3://${BUCKET}/${key}`)
    console.log(`Big uploads work: ${Math.round(fs.statSync(file).size / 1e6)} MB went up in parts, came back whole and was deleted.`)
    return
  }
  const list = JSON.parse(fs.readFileSync(LIST, "utf8"))
  const cfg = JSON.parse(fs.readFileSync(path.join(root, "public/cloud-config.json"), "utf8"))
  const state = JSON.parse(curl(["-H", `apikey: ${cfg.anonKey}`, "-H", `Authorization: Bearer ${cfg.anonKey}`, `${cfg.url}/rest/v1/league_state?select=data`]))[0].data
  const keys = [...new Set([...(state.masterVideos ?? []).map((m) => m.url), ...state.games.map((g) => g.videoUrl)].filter((u) => u?.startsWith(`${PUBLIC}/`)).map((u) => u.split(/[?#]/)[0].slice(PUBLIC.length + 1)))]
  for (const k of Object.keys(list)) if (!keys.includes(k)) delete list[k]
  const save = () => fs.writeFileSync(LIST, JSON.stringify(Object.fromEntries(Object.entries(list).sort()), null, 1) + "\n")
  let failed = 0
  for (const key of keys.filter((k) => !list[k] || (list[k].file && !list[k].file.endsWith(`-w${COPY_STYLE}.mp4`)))) {
    try {
      const f = facts(`${PUBLIC}/${key}`)
      if (isLight(f)) {
        list[key] = { file: null }
        console.log(`plays as it is: ${key}`)
      } else {
        const local = path.join(work, "original"), out = path.join(work, "copy.mp4")
        curl(["-o", local, `${PUBLIC}/${key}`])
        const made = makeCopy(local, out, f)
        const file = `views/${key.replace(/^videos\//, "").replace(/\.[^.]+$/, "")}-w${COPY_STYLE}.mp4`
        send(s3(), out, decodeURIComponent(file))
        list[key] = { file, ...(f.hdr ? { hdr: true } : {}) }
        console.log(`made ${file}: ${Math.round(f.bits / 1e5) / 10} to ${Math.round(made.bits / 1e5) / 10} Mbps`)
        fs.rmSync(local)
        fs.rmSync(out)
      }
      save()
    } catch (e) {
      failed++
      console.log(`::warning::No lighter copy of ${key}: ${String(e.message).split("\n")[0]}. The site plays the original until the next night.`)
    }
  }
  save()
  if (failed) process.exitCode = 1
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
