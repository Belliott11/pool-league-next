// An editor's phone with an old copy and unsent edits, opened twice against a made-up server on this computer (2026-12-31). Its old copy must
// never be saved over the newer data without the editor choosing that. On 2026-12-29 the second opening did, and 117 clip reviews went.
//   npm run build && node scripts/old-copy-rehearsal.mjs <league data .json>
import { createServer } from "node:http"
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs"
import { extname, join, resolve } from "node:path"
import { createRequire } from "node:module"

const league = JSON.parse(readFileSync(process.argv[2], "utf8"))
const old = league.data ?? league
for (const g of old.games) g.liveInProgress = false
const news = structuredClone(old)
news.players.push({ id: "g-newcomer", name: "Newcomer" })
const OLD_AT = "2026-12-02T17:36:30.063+00:00", TOKEN = "editor-token"
const USER = { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", email: "editor@example.com" }
let row, saves
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }
const server = createServer(async (q, s) => {
  const url = new URL(q.url, "http://x")
  const send = (d, status = 200) => { s.writeHead(status, { ...cors, "content-type": "application/json" }); s.end(d === undefined ? "" : JSON.stringify(d)) }
  if (q.method === "OPTIONS") return send(undefined, 204)
  const chunks = []
  for await (const c of q) chunks.push(c)
  const one = (q.headers.accept ?? "").includes("vnd.pgrst.object")
  if (url.pathname === "/rest/v1/league_state") {
    if (q.method === "GET") return send(one ? row : [row])
    if (url.searchParams.get("updated_at") !== `eq.${row.updated_at}`) return send([])
    row = { ...row, ...JSON.parse(Buffer.concat(chunks).toString()) }
    saves++
    return send([{ updated_at: row.updated_at }])
  }
  if (url.pathname === "/rest/v1/admins") return send(one ? { user_id: USER.id } : [{ user_id: USER.id }])
  if (url.pathname === "/auth/v1/user") return send(USER)
  return send(one ? null : [])
})
await new Promise((r) => server.listen(0, "127.0.0.1", r))
const API = `http://127.0.0.1:${server.address().port}`
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" }
const site = createServer((q, s) => {
  const f = join(resolve("dist"), decodeURIComponent(q.url.split("?")[0]).replace(/^\/pool-league-next/, ""))
  if (/cloud-config\.json/.test(q.url)) { s.writeHead(200, { "content-type": "application/json" }); return s.end(JSON.stringify({ url: API, anonKey: "rehearsal" })) }
  const at = existsSync(f) && !statSync(f).isDirectory() ? f : resolve("dist/index.html")
  s.writeHead(200, { "content-type": TYPES[extname(at)] ?? "application/octet-stream" })
  createReadStream(at).pipe(s)
})
await new Promise((r) => site.listen(0, "127.0.0.1", r))
const base = `http://127.0.0.1:${site.address().port}/`
const { chromium } = createRequire(import.meta.url)("playwright")
const browser = await chromium.launch()
let failed = 0
const is = (name, got, want) => { const ok = got === want; if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : `got ${got}, wanted ${want}`) }
const phone = async (unsent) => {
  row = { id: 1, data: structuredClone(news), updated_at: "2026-12-23T16:42:20.871834+00:00" }
  saves = 0
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block", bypassCSP: true })
  await ctx.route((u) => !u.toString().startsWith("http://127.0.0.1"), (r) => r.abort())
  await ctx.addInitScript(([state, at, token, user, waiting]) => {
    if (localStorage.getItem("rehearsal")) return
    localStorage.setItem("rehearsal", "1")
    localStorage.setItem("pooleanIntelWho", "guest")
    localStorage.setItem("pooleanIntelState", state)
    localStorage.setItem("pooleanIntelCloudVersion", at)
    localStorage.setItem("pooleanIntelUnsent", waiting ? "1" : "0")
    localStorage.setItem("pooleanIntelAuth", JSON.stringify({ access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 1e7, expires_at: Math.floor(Date.now() / 1000) + 1e7, user }))
  }, [JSON.stringify(old), OLD_AT, TOKEN, USER, unsent])
  const p = await ctx.newPage()
  p.setDefaultTimeout(15000)
  p.on("dialog", (d) => d.accept())
  return p
}
const has = () => row.data.players.some((x) => x.id === "g-newcomer")
const asks = (p) => p.getByRole("button", { name: "Overwrite the cloud with mine" }).waitFor({ timeout: 12000 }).then(() => true, () => false)

const p = await phone(true)
for (const n of ["first", "second", "third"]) {
  await p.goto(base + "#/games")
  if (n !== "first") await p.reload()
  is(`the ${n} opening asks what to do`, await asks(p), true)
  is(`the ${n} opening leaves the newer data alone`, has(), true)
}
is("nothing was saved", saves, 0)

// The editor can still choose their own copy.
await p.getByRole("button", { name: /overwrite/i }).first().click()
await p.waitForTimeout(3000)
is("choosing this device's copy saves it", saves > 0 && !has(), true)
await browser.close()
server.close()
site.close()
console.log(failed ? `${failed} failed` : "All good")
process.exit(failed ? 1 : 0)
