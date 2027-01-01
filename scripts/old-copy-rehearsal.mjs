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
let row, saves, guard = false
const pages = []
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
    const sent = JSON.parse(Buffer.concat(chunks).toString())
    // The save guard, as far as this rehearsal needs it (supabase/history.sql; its real rules are checked by restore-rehearsal.mjs).
    if (guard === "old") return send({ code: "LG002", message: "Not saved: this page is an older version of the site. Reload it to send your edits." }, 400)
    if (guard && !q.headers["x-league-replace"] && sent.data.players.length < row.data.players.length) return send({ code: "LG001", message: "Not saved: it would remove 2 players from the shared copy." }, 400)
    pages.push(q.headers["x-intel-page"])
    row = { ...row, ...sent }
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
const phone = async (unsent, at = OLD_AT) => {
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
  }, [JSON.stringify(old), at, TOKEN, USER, unsent])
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

// The save guard: an old copy that looks up to date (how 2026-12-29 happened). Nothing is lost unless the editor says so.
guard = true
for (const pick of ["Use the shared version", "Save mine anyway"]) {
  const g = await phone(true, "2026-12-23T16:42:20.871834+00:00")
  await g.goto(base + "#/games")
  const said = await g.getByRole("alert").filter({ hasText: "it would remove 2 players" }).waitFor({ timeout: 12000 }).then(() => true, () => false)
  is("a refused save says what it would remove", said, true)
  if (process.env.SHOT) await g.screenshot({ path: `${process.env.SHOT}-much.png` })
  is("and the shared copy is untouched", has() && saves === 0, true)
  await g.getByRole("button", { name: pick }).click()
  await g.waitForTimeout(3000)
  is(`${pick}: the shared copy`, has(), pick === "Use the shared version")
  is(`${pick}: the note is gone`, await g.getByRole("button", { name: pick }).count(), 0)
}
guard = "old"
const o = await phone(true, "2026-12-23T16:42:20.871834+00:00")
await o.goto(base + "#/games")
is("a page too old to save offers a reload", await o.getByRole("button", { name: "Reload", exact: true }).waitFor({ timeout: 12000 }).then(() => true, () => false), true)
guard = false
await o.getByRole("button", { name: "Reload", exact: true }).click()
await o.waitForTimeout(6000)
is("and its edit is sent after the reload", saves > 0, true)
is("every save says which page it came from", pages.length > 0 && pages.every((p) => p === "1"), true)
await browser.close()
server.close()
site.close()
console.log(failed ? `${failed} failed` : "All good")
process.exit(failed ? 1 : 0)
