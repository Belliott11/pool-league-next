// Cuts every clip the site plays into its own short file and puts it next to the recordings, so a clip loads a few hundred KB
// instead of a 150 to 280 MB game recording. Run it again after reviewing clips or logging new games: cuts already made are kept.
//
//   npm run cut-clips                  cut, upload, and list them in src/data/clip-cuts.json
//   npm run cut-clips -- --pictures    only the missing pictures of plays and stills
//   npm run cut-clips -- --loops       only the missing light loop copies of cuts already made (src/data/clip-loops.json)
//   npm run cut-clips -- --dry         cut only, into the work folder, to look at them first
//   npm run cut-clips -- --trailer-preview   make the season trailer from the cuts already uploaded, into the work folder, and stop
//   npm run cut-clips -- --night-preview [date]   make a night's reel (the latest by default), wide and vertical, into the work folder
//
// Needs ffmpeg and curl. Uploading needs a Cloudflare API token with Workers R2 Storage Edit, in CLOUDFLARE_API_TOKEN (a Claude cloud
// session's network proxy adds it instead). CLIP_SOURCES can name a folder that already holds the recordings, to skip downloading them,
// and CLIP_WORK a folder to cut into, so a dry run's cuts are uploaded as they are.
// Then commit src/data/clip-cuts.json and the site plays the cuts.
// The night reels have spoken commentary when PIPER_VOICE names a Piper voice (.onnx) and PIPER the Python that has piper-tts
// (default python3): see speak() below. Without it they are made silent, as before.
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { addMusic, withMusic, withoutMusic } from "./reel-music.mjs"

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
const MANIFEST = path.join(root, "src/data/clip-cuts.json")
const BUCKET = process.env.CLIP_BUCKET || "pooleanintel"
const dry = process.argv.includes("--dry")
const work = process.env.CLIP_WORK || fs.mkdtempSync(path.join(os.tmpdir(), "clip-cuts-")) // CLIP_WORK keeps cuts between runs
fs.mkdirSync(work, { recursive: true })
const reelSources = new Set() // recordings downloaded for reels, removed once every reel is made
const token = process.env.CLOUDFLARE_API_TOKEN
const auth = token ? ["-H", `Authorization: Bearer ${token}`] : []

const curl = (args, opts = {}) => execFileSync("curl", ["-sS", "--fail-with-body", "--retry", "3", ...args], { maxBuffer: 1 << 26, ...opts })
const api = (p, args = []) => JSON.parse(curl([...auth, ...args, `https://api.cloudflare.com/client/v4${p}`]).toString())

// Commentary for the night reels: Piper (offline text to speech, github.com/rhasspy/piper), so nothing is sent anywhere and it costs
// nothing. The words come from the site's own play-by-play (src/lib/reelCalls.ts, in the plan). VOICE is false when Piper or the voice
// is missing, and the reels are made silent.
const PIPER = process.env.PIPER || "python3"
const PIPER_VOICE = process.env.PIPER_VOICE || ""
const VOICE = (() => {
  if (!PIPER_VOICE || !fs.existsSync(PIPER_VOICE)) return false
  try { execFileSync(PIPER, ["-m", "piper", "--help"], { stdio: "ignore" }); return true } catch { return false }
})()
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim())
/** Says `text` into `file` (a WAV), a touch quicker than Piper's default, like a broadcaster. Returns its length in seconds. */
function speak(text, file) {
  execFileSync(PIPER, ["-m", "piper", "-m", PIPER_VOICE, "-f", file, "--length-scale", "0.9", "--sentence-silence", "0.15"], { input: text, stdio: ["pipe", "ignore", "ignore"] })
  return probe(file)
}

// 1. The league data, through the public read key, as the site reads it.
const cfg = JSON.parse(fs.readFileSync(path.join(root, "public/cloud-config.json"), "utf8"))
const stateFile = path.join(work, "state.json")
const rows = JSON.parse(curl(["-H", `apikey: ${cfg.anonKey}`, "-H", `Authorization: Bearer ${cfg.anonKey}`, `${cfg.url}/rest/v1/league_state?select=data`]).toString())
fs.writeFileSync(stateFile, JSON.stringify(rows[0].data))

// 2. Which stretch of which recording each clip plays (the site's own rules, src/lib/clipCuts.ts).
const planFile = path.join(work, "plan.json")
const trailerFile = path.join(work, "trailer-keys.json")
const mixtapeFile = path.join(work, "mixtapes.json")
const nightFile = path.join(work, "nights.json")
execFileSync("npx", ["vitest", "run", "src/lib/clipCuts.plan.test.ts"], { cwd: root, stdio: "ignore", env: { ...process.env, CLIP_STATE: stateFile, CLIP_PLAN: planFile, CLIP_TRAILER: trailerFile, CLIP_MIXTAPES: mixtapeFile, CLIP_NIGHTS: nightFile } })
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"))
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {}
// Higher quality (2026-12-16, asked: "make everything higher res"): the recordings are 1280x720 at about 1 Mbps, so cuts keep their
// full size at near-lossless settings instead of being squeezed to 900 kbps, and nothing is made smaller than the recording.
// CUT_STYLE is in each cut's file name (-c<style>.mp4); a cut made under an older style is cut again (its loop and picture follow).
const CUT_STYLE = 3 // 3 (2026-12-16): 60 frames a second (SMOOTH). 2: full quality
const PICTURE_STYLE = 2
const current = (key) => !!manifest[key] && manifest[key].endsWith(`-c${CUT_STYLE}.mp4`)
const todo = plan.filter((c) => !current(c.key))
console.log(`${plan.length} clips, ${plan.length - todo.length} already cut, ${todo.length} to cut`)
// --trailer-preview: make the trailer from the cuts already uploaded, into the work folder, and stop (nothing cut or uploaded).
if (process.argv.includes("--trailer-preview")) {
  const list = JSON.parse(fs.readFileSync(trailerFile, "utf8")).filter((p) => manifest[p.key] || manifest[p.key.split("|f")[0]])
  const origin = new URL(plan[0].url).origin
  const out = path.join(work, "trailer-preview.mp4")
  const secs = makeTrailer(list, (k) => `${origin}/${manifest[k] ?? manifest[k.split("|f")[0]]}`, out)
  addMusic(out, withMusic(out), "trailer")
  console.log(`trailer preview: ${list.length} plays, ${secs} s, ${withMusic(out)}`)
  process.exit(0)
}

let account = process.env.CLOUDFLARE_ACCOUNT_ID || "45bdfa8bb68273ea324a958d302f5fe2" // the pooleanintel bucket's account
const SHARES = path.join(root, "src/data/clip-shares.json")
const shares = fs.existsSync(SHARES) ? JSON.parse(fs.readFileSync(SHARES, "utf8")) : {}
// Every cut clip also gets a picture of the play, for the preview of its share link (src/lib/clipShare.ts).
// A clip that goes badly for someone is never offered for sharing. A picture is made again when the cut changes (a follow added or moved).
// A cut for the film viewer (`film`) may be of a play that was shared before, whose link stays.
for (const c of plan) if (!c.shareable && !c.film && shares[c.id]) delete shares[c.id]
// Every other clip and still gets a picture too (asked 2026-12-10: "take a picture of every clip and still, also bad ones should still show"),
// listed apart in src/data/clip-posters.json so it is never offered for sharing. A clip that becomes shareable moves to clip-shares.json.
const POSTERS = path.join(root, "src/data/clip-posters.json")
const posters = fs.existsSync(POSTERS) ? JSON.parse(fs.readFileSync(POSTERS, "utf8")) : {}
const planIds = new Set(plan.map((c) => c.id))
for (const id of Object.keys(posters)) if (!planIds.has(id) || shares[id]) delete posters[id]
const hasPicture = (c) => { const e = c.shareable || (c.film && shares[c.id]) ? shares[c.id] : posters[c.id]; return e?.key === c.key && e?.pstyle === PICTURE_STYLE }
const needPoster = plan.filter((c) => !hasPicture(c) && (manifest[c.key] || todo.includes(c)))
// A shareable clip that knows where the play is (a follow path, or the editor's crop) also gets a vertical video for Instagram stories and
// reels: 9:16, following the play across, with sound and a caption. Made again when the cut changes or VERTICAL_STYLE is bumped.
const VERTICAL_STYLE = 7 // 7 (2026-12-16): 60 frames a second. 6 6 (2026-12-16): 1080 by 1920, Instagram's own size, at a better bitrate. 5 5 (2026-12-15): branded POOLEAN and poolean.net, not Intel. 4 (2026-12-10): the editor's zoom, not a fixed 80% of the height
const canVertical = (c) => c.shareable && !c.still && (c.follow || c.frameX !== null) // a still is a picture, never a video
const needVertical = plan.filter((c) => canVertical(c) && (manifest[c.key] || todo.includes(c)) && (!shares[c.id]?.vertical || shares[c.id].key !== c.key || shares[c.id].vstyle !== VERTICAL_STYLE))
const findAccount = () => {
  if (account) return
  const list = api("/accounts").result
  if (list.length !== 1) throw new Error(`Set CLOUDFLARE_ACCOUNT_ID: the token sees ${list.length} accounts`)
  account = list[0].id
}
if (!dry && (todo.length || needPoster.length || needVertical.length)) findAccount()

// Cloudflare's API answers 429 when uploads come fast (many pictures in a row), so each upload waits and tries again on its own,
// without curl's --retry, which runs the bodies of every try together.
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const upload = (file, key, type) => {
  const p = `/accounts/${account}/r2/buckets/${BUCKET}/objects/${key.split("/").map(encodeURIComponent).join("/")}`
  for (let i = 0; ; i++) {
    const out = (() => { try { return execFileSync("curl", ["-sS", ...auth, "-X", "PUT", "-H", `Content-Type: ${type}`, "--data-binary", `@${file}`, `https://api.cloudflare.com/client/v4${p}`], { maxBuffer: 1 << 26 }).toString() } catch (e) { return String(e.stdout ?? "") } })()
    let res = null
    try { res = JSON.parse(out) } catch { /* cut off: try again */ }
    if (res?.success) return
    if (i >= 6) throw new Error(`upload of ${key} failed: ${out.slice(0, 300)}`)
    pause(2000 * 2 ** i)
  }
}
// It counts once the public link serves it. Then it is asked for once through poolean.net/v/, where the site and the app play it from, so
// Cloudflare has a copy before anyone opens it (asked 2026-12-24, AdamMirmina/poolean#276). A miss there only means the first viewer waits.
const EDGE = "https://poolean.net/v"
const warm = (key) => { try { curl(["-o", "/dev/null", "--max-time", "60", `${EDGE}/${key}`]) } catch { console.log(`\nnot warmed: ${key}`) } }
const served = (origin, key) => {
  const head = curl(["-I", "-o", "/dev/null", "-w", "%{http_code}", `${origin}/${key}`]).toString()
  if (head !== "200") throw new Error(`${key} uploaded but the public link answered ${head}`)
  warm(key)
}
// The light copy of a cut that a tile or a header loops silently (2026-12-13): 480 lines at a lower bitrate (720 for a few hours on 2026-12-16), no sound (the recordings
// have none), a keyframe every second like the cut. About a third of the cut's size and hard to tell apart at a tile's size; a tap
// still plays the cut. Same length and start as the cut, so every time on the site holds for both. Listed in src/data/clip-loops.json
// by the cut's key; LOOP_STYLE bumps when the look changes, so the next run makes them all again.
const LOOPS = path.join(root, "src/data/clip-loops.json")
const LOOP_STYLE = 4 // 4 (2026-12-16): back to 480 lines and at most 500 kbps, 60 frames a second from the cut, so phones load tiles light. 3: 720 lines at 60. 2: 720 lines at 30
const loops = fs.existsSync(LOOPS) ? JSON.parse(fs.readFileSync(LOOPS, "utf8")) : {}
const loopPath = (cut) => cut.replace(/\.mp4$/, `-loop${LOOP_STYLE}.mp4`)
const makeLoop = (cut, out) =>
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", cut, "-vf", "scale=-2:'min(480,ih)':flags=lanczos,setsar=1", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "30",
    "-maxrate", "500k", "-bufsize", "1000k", "-pix_fmt", "yuv420p", "-g", "60", "-movflags", "+faststart", out])
// The follow camera as ffmpeg filters: crop to 1/zoom of the picture, centred on the path (straight lines between its points, a point every
// 0.2 s of cut time) and kept inside the picture, then scaled back up. `at` gives a still crop at one moment instead (the picture of the play).
const along = (path, k) => {
  let e = String(path[0][k])
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1], dt = b.t - a.t
    const slope = (b[k] - a[k]) / dt
    if (dt > 0 && Math.abs(slope) > 1e-5) e += `+(${slope.toFixed(5)})*clip(t-${a.t},0,${dt.toFixed(2)})`
  }
  return e
}
const pointAt = (path, t) => {
  if (t <= path[0].t) return path[0]
  const i = path.findIndex((p) => p.t >= t)
  if (i < 0) return path[path.length - 1]
  const a = path[i - 1], b = path[i], k = (t - a.t) / (b.t - a.t || 1)
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}
const followCrop = (f, at) => {
  const p = at === undefined ? null : pointAt(f.path, at)
  const x = p ? String(p.x) : along(f.path, "x")
  const y = p ? String(p.y) : along(f.path, "y")
  return `crop=w=trunc(iw/${f.zoom}/2)*2:h=trunc(ih/${f.zoom}/2)*2:x='clip(iw*(${x})-ow/2,0,iw-ow)':y='clip(ih*(${y})-oh/2,0,ih-oh)'`
}
// 60 frames a second (asked 2026-12-16: "the videos need a fps boost"): the recordings are 30, so every second frame is built from its
// neighbours by motion (ffmpeg's minterpolate). Applied after a crop and before scaling up, where it has the fewest pixels to move. It is
// slow (about 15 s of work a second of video, one core each), so the cuts, vertical videos and reel stretches run on every core at once.
const SMOOTH = "minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1"
// A recording already filmed at 60 (or near it) has real in-between frames, better than made-up ones and far quicker.
const rates = new Map()
const smooth = (local) => {
  if (!rates.has(local)) {
    const [n, d] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate", "-of", "csv=p=0", local]).toString().trim().split("/").map(Number)
    rates.set(local, n / (d || 1))
  }
  return rates.get(local) >= 50 ? "fps=60" : SMOOTH
}
const PAR = Math.max(1, os.cpus().length)
// Runs ffmpeg argument lists side by side, PAR at a time, and waits for all. A failed one leaves no file, so the caller's own run of
// the same command (which skips a file that exists) tries it again and shows the error.
function runParallel(jobs) {
  if (!jobs.length) return
  const code = `const {spawn}=require("child_process"),fs=require("fs");const jobs=JSON.parse(fs.readFileSync(0,"utf8"));let i=0,live=0;` +
    `const next=()=>{if(i>=jobs.length&&!live)process.exit(0);while(live<${PAR}&&i<jobs.length){const a=jobs[i++];live++;` +
    `spawn("ffmpeg",a,{stdio:"ignore"}).on("close",(c)=>{if(c)fs.rmSync(a[a.length-1],{force:true});live--;next()})}};next()`
  execFileSync("node", ["-e", code], { input: JSON.stringify(jobs), stdio: ["pipe", "inherit", "inherit"] })
}
// The vertical frame's height as a share of the recording's: the editor's zoom (the same player size they framed), never wider than 80%
// of the height, and not tighter than 40% so the picture is not blown up past about three times.
const vShare = (zoom) => Math.min(0.8, Math.max(0.4, 1 / (zoom || 1.25)))
const vCrop = (x, y, zoom) => `crop=w=trunc(ih*${vShare(zoom).toFixed(3)}*9/16/2)*2:h=trunc(ih*${vShare(zoom).toFixed(3)}/2)*2:x='clip(iw*(${x})-ow/2,0,iw-ow)':y='clip(ih*(${y})-oh/2,0,ih-oh)'`
// The vertical video: the editor's zoom of the recording's height (vShare), 9/16 of that wide, centred on the play (the follow path, or
// the editor's crop held still), 720 by 1280, with the site's name at the top and what, who and when at the bottom. Keeps the sound.
function verticalJob(c, local, out) {
  const fonts = path.join(root, "scripts/og-fonts")
  const tmp = fs.mkdtempSync(path.join(work, "v-"))
  const text = (name, s) => (fs.writeFileSync(path.join(tmp, name), s), path.join(tmp, name))
  const x = c.follow ? along(c.follow.path, "x") : String(c.frameX)
  const y = c.follow ? along(c.follow.path, "y") : "0.5"
  const day = new Date(`${c.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })
  // The title (a hand-written caption when there is one) wrapped to the frame; a longer one grows the bar upward.
  // 1080 by 1920 since 2026-12-16 (was 720 by 1280): every size below is the old one times K, so the layout is unchanged.
  const K = 1.5, k = (n) => Math.round(n * K)
  const title = fitCaption(c.title, k(640), k(48), 3), extra = (title.lines - 1) * title.step
  const vf = [
    // At the editor's zoom (vShare), following the play up and down as well as across.
    vCrop(x, y, c.follow?.zoom),
    smooth(local),
    "scale=1080:1920:flags=lanczos,setsar=1",
    "eq=contrast=1.05:saturation=1.15",
    `drawbox=x=0:y=0:w=iw:h=${k(110)}:color=black@0.35:t=fill`,
    `drawtext=fontfile=${path.join(fonts, "Anybody-Display.ttf")}:textfile=${text("brand.txt", "POOLEAN")}:fontcolor=white:fontsize=${k(38)}:x=(w-text_w)/2:y=${k(40)}`,
    `drawbox=x=0:y=ih-${k(230) + extra}:w=iw:h=${k(170) + extra}:color=black@0.5:t=fill`,
    `drawbox=x=0:y=ih-${k(230) + extra}:w=${k(10)}:h=${k(170) + extra}:color=0x2f7de1:t=fill`,
    `drawtext=fontfile=${path.join(fonts, "HankenGrotesk-Bold.ttf")}:textfile=${text("title.txt", title.text)}:fontcolor=white:fontsize=${title.size}:line_spacing=${title.step - title.size}:x=${k(40)}:y=h-${k(205) + extra}`,
    `drawtext=fontfile=${path.join(fonts, "HankenGrotesk-Regular.ttf")}:textfile=${text("date.txt", `${day}   poolean.net`)}:fontcolor=white@0.85:fontsize=${k(30)}:x=${k(42)}:y=h-${k(135)}`,
  ].join(",")
  return ["-v", "error", "-y", "-ss", String(c.start), "-i", local, "-t", String(Math.max(0.5, c.end - c.start)), "-vf", vf,
    "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "8000k", "-bufsize", "16000k", "-pix_fmt", "yuv420p", "-r", "60", "-g", "60",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]
}
function makeVertical(c, local, out) {
  if (!fs.existsSync(out)) execFileSync("ffmpeg", verticalJob(c, local, out))
}
// A cut: the clip's stretch at 60 frames a second, a keyframe every second so a tap seeks at once. A followed clip has the follow camera
// cut into it, scaled back to the recording's height.
const cutJob = (c, local, out) => ["-v", "error", "-y", "-ss", String(c.start), "-i", local, "-t", String(Math.max(0.5, c.end - c.start)),
  "-vf", c.follow ? `${followCrop(c.follow)},${smooth(local)},scale=-2:${lines(local)}:flags=lanczos,setsar=1` : smooth(local),
  "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "4000k", "-bufsize", "8000k", "-pix_fmt", "yuv420p", "-r", "60", "-g", "60",
  "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(data).sort()), null, 1) + "\n")
// The recording's height in lines, capped at 1080: a followed cut or a picture is scaled back up to it, never past the real detail.
const heights = new Map()
function lines(local) {
  if (!heights.has(local)) heights.set(local, Math.min(1080, Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "csv=p=0", local]).toString().trim()) || 720))
  return heights.get(local)
}
// An HDR original is cut from its viewing copy, which has normal colors: cut straight from the original it would look washed out.
const VIEWS = path.join(root, "src/data/viewing-copies.json")
const views = fs.existsSync(VIEWS) ? JSON.parse(fs.readFileSync(VIEWS, "utf8")) : {}
function sourceOf(url) {
  const view = views[new URL(url).pathname.slice(1)]
  const file = decodeURIComponent(new URL(url).pathname.split("/").pop())
  let local = process.env.CLIP_SOURCES ? path.join(process.env.CLIP_SOURCES, file) : ""
  if (!local || !fs.existsSync(local)) {
    local = path.join(work, file)
    if (!fs.existsSync(local)) {
      console.log(`downloading ${file}`)
      curl(["-o", local, view?.hdr ? `${new URL(url).origin}/${view.file}` : url])
    }
  }
  return { file, local, dir: new URL(url).pathname.split("/").slice(-2, -1)[0], origin: new URL(url).origin }
}

// --night-preview [date]: make a night's reel, wide and vertical, into the work folder from the recordings, and stop (nothing uploaded).
const nights = fs.existsSync(nightFile) ? JSON.parse(fs.readFileSync(nightFile, "utf8")) : []
const nightTitle = (date) => ["POOLEAN", `${new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })} in 60 seconds`]
if (process.argv.includes("--night-preview")) {
  const want = process.argv[process.argv.indexOf("--night-preview") + 1]
  const n = nights.find((x) => x.date === want) ?? nights.at(-1)
  if (!n) (console.log("no night has 3 good plays yet"), process.exit(0))
  for (const vertical of [false, true]) {
    const out = path.join(work, `night-${n.date}${vertical ? "-v" : ""}.mp4`)
    const secs = makeTrailer(n.plays, () => "", out, { title: () => nightTitle(n.date), vertical, voice: VOICE && { open: n.open, close: n.close } })
    addMusic(out, withMusic(out), "night")
    console.log(`night preview ${n.date}${vertical ? " vertical" : ""}: ${n.plays.length} plays, ${secs} s${VOICE ? ", with commentary" : ", no commentary (no Piper voice)"}, ${withMusic(out)}`)
  }
  for (const f of reelSources) if (f.startsWith(work) && fs.existsSync(f)) fs.rmSync(f)
  process.exit(0)
}

// 3. One recording at a time: fetch it, cut its clips and pictures, upload them, let it go.
// --pictures: only the missing pictures (no cuts, vertical videos or reels), then stop. Safe to run where Piper is missing.
const picturesOnly = process.argv.includes("--pictures")
const loopsOnly = process.argv.includes("--loops")
const byRec = Map.groupBy([...new Set(loopsOnly ? [] : picturesOnly ? needPoster : [...todo, ...needPoster, ...needVertical])], (c) => c.url)
let done = 0
for (const [url, clips] of byRec) {
  const { file, local, dir, origin } = sourceOf(url)
  const nameOf = (c) => `${file.replace(/\.[^.]+$/, "")}_${c.start}-${c.end}${c.follow ? `_f${c.key.split("|f")[1]}` : ""}-c${CUT_STYLE}` // a followed cut has its own name
  // The slow part first, on every core: this recording's cuts and vertical videos. The loop below finds them made.
  if (!picturesOnly) runParallel(clips.flatMap((c) => [
    ...(todo.includes(c) && !fs.existsSync(path.join(work, `${nameOf(c)}.mp4`)) ? [cutJob(c, local, path.join(work, `${nameOf(c)}.mp4`))] : []),
    ...(needVertical.includes(c) && c.shareable && !fs.existsSync(path.join(work, `${nameOf(c)}_v.mp4`)) ? [verticalJob(c, local, path.join(work, `${nameOf(c)}_v.mp4`))] : []),
  ]))
  for (const c of clips) {
    const name = nameOf(c)
    if (!picturesOnly && todo.includes(c)) {
      const out = path.join(work, `${name}.mp4`)
      if (!fs.existsSync(out)) execFileSync("ffmpeg", cutJob(c, local, out))
      const key = `clips/${dir}/${name}.mp4`
      if (!dry) {
        upload(out, key, "video/mp4")
        served(origin, key)
        manifest[c.key] = key
        save(MANIFEST, manifest)
        const loop = path.join(work, `${name}-loop.mp4`)
        makeLoop(out, loop)
        upload(loop, loopPath(key), "video/mp4")
        served(origin, loopPath(key))
        loops[c.key] = loopPath(key)
        save(LOOPS, loops)
        fs.rmSync(loop)
        fs.rmSync(out)
      }
      done++
    }
    if (needPoster.includes(c) && !hasPicture(c)) {
      const pic = path.join(work, `${name}.jpg`)
      const crop = c.follow ? `${followCrop(c.follow, c.time - c.start)},` : ""
      execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(c.time), "-i", local, "-frames:v", "1", "-vf", `${crop}scale=-2:${lines(local)}:flags=lanczos`, "-q:v", "2", pic])
      const key = `clips/${dir}/${name}.jpg`
      if (!dry) {
        upload(pic, key, "image/jpeg")
        served(origin, key)
        if (c.shareable || (c.film && shares[c.id])) {
          shares[c.id] = c.film ? { ...shares[c.id], poster: key, pstyle: PICTURE_STYLE } : { key: c.key, title: c.title, poster: key, pstyle: PICTURE_STYLE }
          save(SHARES, shares)
        } else {
          posters[c.id] = { key: c.key, poster: key, pstyle: PICTURE_STYLE }
          save(POSTERS, posters)
        }
        fs.rmSync(pic)
      }
    }
    if (!picturesOnly && needVertical.includes(c) && shares[c.id]) {
      const out = path.join(work, `${name}_v.mp4`)
      makeVertical(c, local, out)
      const key = `clips/${dir}/${name}_v.mp4`
      if (!dry) {
        upload(out, key, "video/mp4")
        served(origin, key)
        shares[c.id] = { ...shares[c.id], vertical: key, vstyle: VERTICAL_STYLE }
        save(SHARES, shares)
        fs.rmSync(out)
      }
    }
    process.stdout.write(`\r${done}/${todo.length} cut`)
  }
  if (local.startsWith(work)) fs.rmSync(local)
}
// A clip's title follows its review (a new label or player), so known ones are brought up to date.
let renamed = 0
for (const c of plan) {
  if (!c.film && shares[c.id] && shares[c.id].title !== c.title) {
    shares[c.id].title = c.title
    renamed++
  }
}
if (!dry) save(SHARES, shares)
if (!dry) save(POSTERS, posters)
// 3b. The light loop copy of every cut that has none yet (cuts from before 2026-12-13, or a new LOOP_STYLE), made from the uploaded cut
// (about 1 MB) rather than the recording. A loop whose cut is gone is dropped from the list.
if (!dry && !picturesOnly) {
  for (const k of Object.keys(loops)) if (!manifest[k]) delete loops[k]
  const missing = Object.keys(manifest).filter((k) => loops[k] !== loopPath(manifest[k]))
  const origin = new URL(plan[0].url).origin
  if (missing.length) findAccount()
  let made = 0
  for (const k of missing) {
    const cut = path.join(work, "loop-src.mp4")
    const loop = path.join(work, "loop.mp4")
    curl(["-o", cut, `${origin}/${manifest[k]}`])
    makeLoop(cut, loop)
    upload(loop, loopPath(manifest[k]), "video/mp4")
    served(origin, loopPath(manifest[k]))
    loops[k] = loopPath(manifest[k])
    save(LOOPS, loops)
    fs.rmSync(cut)
    fs.rmSync(loop)
    process.stdout.write(`\r${++made}/${missing.length} loops`)
  }
  save(LOOPS, loops)
}
if (loopsOnly) (console.log("\ncommit src/data/clip-loops.json"), process.exit(0))
if (picturesOnly) (console.log(`\n${needPoster.length} pictures; commit src/data/clip-shares.json and src/data/clip-posters.json`), process.exit(0))
// 4. The season trailer: the season's best plays (followed where the clip has a follow) as a short edit, made again when the plays or the
// look change. A title card, then each play at normal speed from its run-up to the end of its cut, with a caption (what, who, when,
// and which play of how many), a different transition into each one, and an end card with the site's address. Music is added in step 7. Listed in
// src/data/trailer.json for the site. TRAILER_LOOK=1 makes it again with the same plays (to try a new look).
const TRAILER = path.join(root, "src/data/trailer.json")
const TRAILER_STYLE = 9 // 9 (2026-12-16): 60 frames a second. 8 8 (2026-12-16): higher quality encode. 7 7 (2026-12-15): branded POOLEAN and poolean.net. bump when the look changes, so the next run makes it again
const plays = (fs.existsSync(trailerFile) ? JSON.parse(fs.readFileSync(trailerFile, "utf8")) : []).filter((p) => manifest[p.key])
const wanted = plays.map((p) => p.key)
const had = fs.existsSync(TRAILER) ? JSON.parse(fs.readFileSync(TRAILER, "utf8")) : null
const stale = JSON.stringify(had?.clips) !== JSON.stringify(wanted) || had?.style !== TRAILER_STYLE || process.env.TRAILER_LOOK === "1"
if (!dry && plays.length >= 3 && stale) {
  const origin = new URL(plan[0].url).origin
  const out = path.join(work, "trailer.mp4")
  const seconds = makeTrailer(plays, (k) => `${origin}/${manifest[k]}`, out)
  let h = 0x811c9dc5
  for (const ch of `${TRAILER_STYLE}|${wanted.join(",")}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  const key = `clips/trailer/season-${h.toString(36)}.mp4` // a new name each time, so nobody gets an old copy
  upload(out, key, "video/mp4")
  served(origin, key)
  fs.writeFileSync(TRAILER, JSON.stringify({ file: key, seconds, style: TRAILER_STYLE, clips: wanted }, null, 1) + "\n")
  console.log(`\nseason trailer: ${plays.length} plays, ${seconds} s`)
  fs.rmSync(out)
}

// 5. Player mixtapes: each player's own best plays of the season as a reel (the trailer's look, with their name on the title card), for
// anyone with at least three good plays. Made again when a player's plays change or MIXTAPE_STYLE is bumped. Listed in
// src/data/mixtapes.json; the Player page has the button.
const MIXTAPES = path.join(root, "src/data/mixtapes.json")
const MIXTAPE_STYLE = 7 // 7 (2026-12-16): 60 frames a second. 6 6 (2026-12-16): higher quality encode. 5 5 (2026-12-15): branded POOLEAN and poolean.net. 4: only moments that go well for the player (2026-12-15)
const tapes = (fs.existsSync(mixtapeFile) ? JSON.parse(fs.readFileSync(mixtapeFile, "utf8")) : []).map((t) => ({ ...t, plays: t.plays.filter((p) => manifest[p.key]) })).filter((t) => t.plays.length >= 3)
const hadTapes = fs.existsSync(MIXTAPES) ? JSON.parse(fs.readFileSync(MIXTAPES, "utf8")) : {}
if (!dry && tapes.length) {
  const origin = new URL(plan[0].url).origin
  const next = {}
  for (const t of tapes) {
    const keys = t.plays.map((p) => p.key)
    const old = hadTapes[t.pid]
    if (old && old.style === MIXTAPE_STYLE && JSON.stringify(old.clips) === JSON.stringify(keys) && process.env.TRAILER_LOOK !== "1") {
      next[t.pid] = old
      continue
    }
    const out = path.join(work, `mixtape-${t.pid}.mp4`)
    const seconds = makeTrailer(t.plays, (k) => `${origin}/${manifest[k]}`, out, {
      title: (year) => [t.name.toUpperCase(), `Mixtape, summer ${year}`],
      caption: (p) => p.label,
    })
    let h = 0x811c9dc5
    for (const ch of `${MIXTAPE_STYLE}|${keys.join(",")}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
    const key = `clips/mixtapes/${t.pid}-${h.toString(36)}.mp4`
    upload(out, key, "video/mp4")
    served(origin, key)
    fs.rmSync(out)
    next[t.pid] = { file: key, seconds, style: MIXTAPE_STYLE, clips: keys }
    console.log(`\nmixtape for ${t.name}: ${keys.length} plays, ${seconds} s`)
  }
  fs.writeFileSync(MIXTAPES, JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1) + "\n")
}

// 6. The night in 60 seconds: each filmed night's best plays (up to 6, two from a game at most, none rough, no stills) with the trailer's
// look, the date on the title card, plus a vertical copy for Instagram stories (captions kept clear of the bottom 250 px Instagram covers).
// Made again when a night's plays change, NIGHT_STYLE is bumped, or the commentary comes or goes (a run without the Piper voice keeps
// reels that have it). With the voice each play is called over its own stretch (`call`, reelCalls.ts) and the cards say the date and
// the address. Listed in src/data/night-reels.json (`voice` says whether it talks); the night recap has the buttons.
const NIGHT_REELS = path.join(root, "src/data/night-reels.json")
const NIGHT_STYLE = 7 // 7 (2026-12-16): 60 frames a second. 6 6 (2026-12-16): higher quality encode. 5 5 (2026-12-15): branded POOLEAN and poolean.net. 4 (2026-12-10): the vertical copy at the editor's zoom
const hadNights = fs.existsSync(NIGHT_REELS) ? JSON.parse(fs.readFileSync(NIGHT_REELS, "utf8")) : {}
if (!dry && nights.length) {
  const origin = new URL(plan[0].url).origin
  const next = {}
  for (const n of nights) {
    const keys = n.plays.map((p) => p.key)
    const old = hadNights[n.date]
    if (old && old.style === NIGHT_STYLE && JSON.stringify(old.clips) === JSON.stringify(keys) && (old.voice || !VOICE) && process.env.TRAILER_LOOK !== "1") {
      next[n.date] = old
      continue
    }
    let h = 0x811c9dc5
    for (const ch of `${NIGHT_STYLE}|${keys.join(",")}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
    const entry = { file: "", vertical: "", seconds: 0, style: NIGHT_STYLE, voice: VOICE, clips: keys }
    for (const vertical of [false, true]) {
      const out = path.join(work, `night-${n.date}${vertical ? "-v" : ""}.mp4`)
      const seconds = makeTrailer(n.plays, (k) => `${origin}/${manifest[k]}`, out, { title: () => nightTitle(n.date), vertical, voice: VOICE && { open: n.open, close: n.close } })
      const key = `clips/nights/${n.date}-${h.toString(36)}${vertical ? "-v" : ""}.mp4`
      upload(out, key, "video/mp4")
      served(origin, key)
      fs.rmSync(out)
      if (vertical) entry.vertical = key
      else (entry.file = key), (entry.seconds = seconds)
    }
    next[n.date] = entry
    console.log(`\nnight reel for ${n.date}: ${keys.length} plays, ${entry.seconds} s${VOICE ? ", with commentary" : ""}`)
  }
  fs.writeFileSync(NIGHT_REELS, JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1) + "\n")
}

// 7. Music under every reel listed that has none yet, or an older mix (reel-music.mjs). Takes seconds each: the picture is not made again.
if (!dry) {
  const origin = new URL(plan[0].url).origin
  const score = (key, kind) => {
    const to = withMusic(key), src = path.join(work, "score-src.mp4"), out = path.join(work, "score.mp4")
    if (to === key) return key
    findAccount()
    curl(["-o", src, `${origin}/${withoutMusic(key)}`])
    addMusic(src, out, kind)
    upload(out, to, "video/mp4")
    served(origin, to)
    fs.rmSync(src)
    fs.rmSync(out)
    console.log(`music: ${to}`)
    return to
  }
  const each = (file, kind, one) => {
    if (!fs.existsSync(file)) return
    const all = JSON.parse(fs.readFileSync(file, "utf8"))
    for (const e of one ? [all] : Object.values(all)) {
      if (!e.file) continue
      e.file = score(e.file, kind)
      if (e.vertical) e.vertical = score(e.vertical, kind)
      e.music = true
    }
    fs.writeFileSync(file, JSON.stringify(all, null, 1) + "\n")
  }
  each(TRAILER, "trailer", true)
  each(MIXTAPES, "mixtape")
  each(NIGHT_REELS, "night")
}

// Where each part's spoken line goes in the joined reel. Part k starts where the previous ones end, less a transition each (`X`). A play's
// line starts 0.8 s before the logged moment (a call over the play, the way it is on television), moved earlier if it would run past
// the part's end, and sped up (at most 1.3x) only when it cannot fit at all. Returns the lines with their WAV files.
function voiceCues(parts, X, tmp) {
  const out = []
  let start = 0
  parts.forEach((p, k) => {
    if (k > 0) start += parts[k - 1].secs - X
    if (!p.say) return
    const file = path.join(tmp, `say${k}.wav`)
    let dur
    try { dur = speak(p.say, file) } catch (e) { console.log(`no commentary for part ${k}: ${String(e).slice(0, 120)}`); return }
    const room = p.secs - X - 0.3 // keep the line inside its own part, clear of the next transition
    const tempo = Math.min(1.3, Math.max(1, dur / Math.max(0.5, room - 0.2)))
    const said = dur / tempo
    const local = Math.max(0.2, Math.min(p.moment - 0.8, room - said))
    out.push({ file, at: start + local, tempo, text: p.say })
  })
  return out
}

// A caption that fits a width: one line at `size` when it can, else smaller and wrapped over up to `max` lines (cut with "..." past
// that). Hanken Grotesk Bold averages about 0.52 of its size a character. Hand-written captions (clip-captions.json) can run long.
function fitCaption(s, width, size, max) {
  const wrap = (sz) => {
    const per = Math.max(8, Math.floor(width / (0.52 * sz)))
    const lines = [""]
    for (const w of s.split(/\s+/)) {
      const cur = lines[lines.length - 1]
      if (!cur) lines[lines.length - 1] = w
      else if ((cur + " " + w).length <= per) lines[lines.length - 1] = cur + " " + w
      else lines.push(w)
    }
    return { lines, per }
  }
  let sz = size
  let { lines, per } = wrap(sz)
  while (lines.length > 1 && sz > size * 0.72) ({ lines, per } = wrap((sz = Math.round(sz * 0.9))))
  if (lines.length > max) lines = [...lines.slice(0, max - 1), lines[max - 1].slice(0, per - 3) + "..."]
  return { text: lines.join("\n"), size: sz, lines: lines.length, step: Math.round(sz * 1.18) }
}

// Builds the trailer from the plays' cuts (fetched from `urlOf`) into `out`, and returns its length in whole seconds. Also run by
// itself to look at first: node scripts/cut-clips.mjs --trailer-preview (uses the cuts already uploaded).
// `style`: the title card's lines (given the year) and each play's caption line; the season trailer's by default.
function makeTrailer(list, urlOf, out, style = {}) {
  // `style.vertical`: 720 by 1280 for Instagram stories, each play cut from the recording at the editor's zoom (vShare) around the play (the
  // follow path, else the editor's crop, else the middle), the captions above the bottom 250 px that Instagram covers.
  const V = !!style.vertical
  // `style.voice`: { open, close } for the cards; each play says its own `call`. Spoken lines are mixed in at the end.
  const voice = style.voice || null
  const W = V ? 720 : 1280, H = V ? 1280 : 720, FPS = 60, X = 0.5 // size, frame rate, transition length
  const ky = V ? H / 720 : 1, ks = V ? 0.7 : 1 // where card lines sit, and their size, on the vertical frame
  const capY = V ? 360 : 150, capW = V ? 0.94 : 0.62
  const fonts = path.join(root, "scripts/og-fonts")
  const bold = path.join(fonts, "HankenGrotesk-Bold.ttf"), regular = path.join(fonts, "HankenGrotesk-Regular.ttf"), display = path.join(fonts, "Anybody-Display.ttf")
  const tmp = fs.mkdtempSync(path.join(work, "trailer-"))
  // Text goes through files, so names and labels need no escaping.
  let n = 0
  const text = (s) => {
    const f = path.join(tmp, `t${n++}.txt`)
    fs.writeFileSync(f, s)
    return f
  }
  const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args])
  const enc = ["-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(FPS)]
  const month = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })
  const year = list.map((p) => p.date).sort().at(-1).slice(0, 4)
  const look = "eq=contrast=1.06:saturation=1.18:brightness=0.01,vignette=PI/5"
  const card = (file, secs, lines) => {
    // A dark card with a thin accent bar, the lines fading up one after another.
    const draws = lines.map((l, i) => `drawtext=fontfile=${l.font}:textfile=${text(l.text)}:fontcolor=white:fontsize=${Math.round(l.size * ks)}:x=(w-text_w)/2:y=${Math.round(l.y * ky)}:alpha='min(1,max(0,(t-${0.25 + i * 0.3})/0.45))'`)
    ff(["-f", "lavfi", "-i", `color=c=0x0b1220:s=${W}x${H}:d=${secs}:r=${FPS}`, "-vf", [`drawbox=x=(iw-160)/2:y=${Math.round(lines[0].y * ky) - 34}:w='min(160,160*t/0.6)':h=6:color=0x2f7de1:t=fill`, ...draws, look].join(","), ...enc, file])
    return { file, secs }
  }
  const parts = []
  const [head, sub] = style.title ? style.title(year) : ["POOLEAN", `Top plays, summer ${year}`]
  parts.push({ ...card(path.join(tmp, "intro.mp4"), 3, [
    { font: display, text: head, size: head.length > 14 ? 72 : 92, y: 270 },
    { font: bold, text: sub, size: 44, y: 390 },
  ]), say: voice?.open, moment: 0.6 })
  // The plays' own reel stretches, cut from the recordings with their follow cameras at 60 frames a second (reelWindow in clipCuts.ts:
  // a clip's trim can be tight, and the reel should not stop before the basket), all at once on every core. Kept in the work folder by
  // what they are, so the trailer, a mixtape and a night reel sharing a play make it once.
  fs.mkdirSync(path.join(work, "reel-src"), { recursive: true })
  const stretch = (p) => {
    const rec = sourceOf(p.url).local
    reelSources.add(rec)
    const vx = p.reelFollow ? along(p.reelFollow.path, "x") : String(p.x ?? 0.5)
    const vy = p.reelFollow ? along(p.reelFollow.path, "y") : "0.5"
    const vf = V
      ? `${vCrop(vx, vy, p.reelFollow?.zoom)},${smooth(rec)},scale=720:1280:flags=lanczos,setsar=1`
      : p.reelFollow ? `${followCrop(p.reelFollow)},${smooth(rec)},scale=1280:720:flags=lanczos,setsar=1` : smooth(rec)
    const args = ["-ss", String(p.reel.start), "-i", rec, "-t", String(Math.max(0.5, p.reel.end - p.reel.start)), "-vf", vf, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p"]
    let h = 0x811c9dc5
    for (const ch of JSON.stringify(args)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
    const file = path.join(work, "reel-src", `${h.toString(36)}.mp4`)
    reelSources.add(file)
    return { file, args: ["-v", "error", "-y", ...args, file] }
  }
  const stretches = list.map((p) => (p.reel && p.url ? stretch(p) : null))
  runParallel(stretches.filter((x) => x && !fs.existsSync(x.file)).map((x) => x.args))
  list.forEach((p, i) => {
    const src = path.join(tmp, `src${i}.mp4`)
    if (stretches[i]) {
      if (!fs.existsSync(stretches[i].file)) execFileSync("ffmpeg", stretches[i].args)
      fs.copyFileSync(stretches[i].file, src)
    } else curl(["-o", src, urlOf(p.key)])
    const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src]).toString().trim())
    // The whole reel stretch at normal speed: from 3 s before the logged moment (or the editor's earlier start) to 5 s after it (or past
    // the editor's end). An old cut without a reel stretch plays from 3.5 s before the moment to its end.
    const at = Math.min(Math.max(0, p.at), dur)
    const a = p.reel ? 0 : Math.max(0, at - 3.5), c = dur
    const secs = c - a
    const fadeAt = secs - 1.1
    // What happened (its caption, else what and who), wrapped to fit the bar; a longer one grows the bar upward.
    const what = fitCaption(style.caption ? style.caption(p) : p.described ? p.label : `${p.label}, ${p.player}`, W * capW - 60, V ? 36 : 42, 3)
    const extra = (what.lines - 1) * what.step, top = capY + extra, barH = 110 + extra
    const caption = [
      // The bar slides in, and goes with its words (it used to stay up, empty, after the words faded).
      `drawbox=x=0:y=ih-${top}:w='min(iw*${capW},iw*${capW}*(t-0.3)/0.35)':h=${barH}:color=black@0.55:t=fill:enable='between(t,0.3,${(fadeAt + 0.15).toFixed(2)})'`,
      `drawbox=x=0:y=ih-${top}:w=8:h=${barH}:color=0x2f7de1:t=fill:enable='between(t,0.3,${(fadeAt + 0.15).toFixed(2)})'`,
      `drawtext=fontfile=${bold}:textfile=${text(what.text)}:fontcolor=white:fontsize=${what.size}:line_spacing=${what.step - what.size}:x=36:y=h-${top - 14}:alpha='min(1,max(0,(t-0.5)/0.3))*min(1,max(0,(${fadeAt}-t)/0.3))'`,
      `drawtext=fontfile=${regular}:textfile=${text(`${month(p.date)}   Play ${i + 1} of ${list.length}`)}:fontcolor=white@0.85:fontsize=26:x=38:y=h-${capY - 70}:alpha='min(1,max(0,(t-0.65)/0.3))*min(1,max(0,(${fadeAt}-t)/0.3))'`,
    ]
    const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`
    const file = path.join(tmp, `play${i}.mp4`)
    ff(["-i", src, "-filter_complex",
      `[0:v]${fit},trim=${a.toFixed(2)}:${c.toFixed(2)},setpts=PTS-STARTPTS,fps=${FPS},${look},${caption.join(",")}[v]`,
      "-map", "[v]", "-an", ...enc, file])
    parts.push({ file, secs, say: voice ? p.call : null, moment: at - a })
    fs.rmSync(src)
  })
  parts.push({ ...card(path.join(tmp, "outro.mp4"), 3.4, [
    { font: display, text: "SEE YOU OUT THERE", size: 64, y: 280 },
    { font: bold, text: "poolean.net", size: 40, y: 380 },
    { font: regular, text: "Every play, every stat", size: 28, y: 440 },
  ]), say: voice?.close, moment: 0.4 })
  // Join them with a different transition into each part.
  const kinds = ["fadewhite", "slideleft", "circleopen", "smoothleft", "wipeleft", "radial", "zoomin", "dissolve", "slideup", "fadeblack"]
  const inputs = parts.flatMap((p) => ["-i", p.file])
  const chain = []
  let label = "[0:v]"
  let t = parts[0].secs
  for (let k = 1; k < parts.length; k++) {
    const offset = (t - X).toFixed(2)
    const next = k === parts.length - 1 ? "[out]" : `[x${k}]`
    chain.push(`${label}[${k}:v]xfade=transition=${k === parts.length - 1 ? "fadeblack" : kinds[(k - 1) % (kinds.length - 1)]}:duration=${X}:offset=${offset}${next}`)
    label = next
    t += parts[k].secs - X
  }
  const video = ["-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "6000k", "-bufsize", "12000k", "-pix_fmt", "yuv420p", "-movflags", "+faststart"]
  const cues = voice ? voiceCues(parts, X, tmp) : []
  if (!cues.length) ff([...inputs, "-filter_complex", chain.join(";"), "-map", "[out]", "-an", ...video, out])
  else {
    // Each line starts at its moment (adelay), sped up a little when it would run past its part (atempo, at most 1.3x), all mixed onto
    // one track as long as the video, levelled for phones (loudnorm), in stereo AAC.
    const base = parts.length
    const lanes = cues.map((c, i) => `[${base + i}:a]aresample=48000,${c.tempo > 1 ? `atempo=${c.tempo.toFixed(3)},` : ""}adelay=${Math.round(c.at * 1000)}:all=1[v${i}]`)
    const mix = `${cues.map((_, i) => `[v${i}]`).join("")}amix=inputs=${cues.length}:normalize=0:dropout_transition=0,apad,atrim=0:${t.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11,aformat=sample_rates=48000:channel_layouts=stereo[aout]`
    ff([...inputs, ...cues.flatMap((c) => ["-i", c.file]), "-filter_complex", [...chain, ...lanes, mix].join(";"), "-map", "[out]", "-map", "[aout]", ...video, "-c:a", "aac", "-b:a", "128k", "-shortest", out])
  }
  fs.rmSync(tmp, { recursive: true })
  return Math.round(t)
}

for (const f of reelSources) if (f.startsWith(work) && fs.existsSync(f)) fs.rmSync(f)
console.log(dry ? `\ncut ${done} into ${work}` : `\nuploaded ${done} cuts, ${needPoster.length} pictures and ${needVertical.length} vertical videos; commit src/data/clip-cuts.json, src/data/clip-loops.json, src/data/clip-shares.json, src/data/clip-posters.json, src/data/trailer.json, src/data/mixtapes.json and src/data/night-reels.json`)
