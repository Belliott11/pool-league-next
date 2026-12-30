// Draft night and trades on several real copies of the site at once (2026-12-30): an editor and four captains go through the lottery,
// the draft and a trade against a made-up server on this computer that runs the real season-draft function. What one person does has to
// show on the others by itself, and nothing anyone did may be lost when two people act at the same moment. Nothing online is touched.
//   npm run build && node scripts/season-rehearsal.mjs <league data .json> [folder for pictures]
// (public/test-data.json is a copy of the live league data; it is never committed.)
import { createServer } from "node:http"
import { createHash } from "node:crypto"
import { readFileSync, existsSync, statSync, createReadStream, mkdirSync, mkdtempSync, writeFileSync, copyFileSync, rmSync } from "node:fs"
import { extname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { createRequire } from "node:module"

const [file, shots] = process.argv.slice(2)
if (!file || !existsSync("dist/index.html")) {
  console.error("Build the site, then give the league data file.")
  process.exit(1)
}
const { chromium } = createRequire(import.meta.url)("playwright")
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// ── The made-up server ──
const TEAMS = [["red", "Red", "adam"], ["blue", "Blue", "ben"], ["gold", "Gold", "reilly"], ["green", "Green", "phillip"]]
const keyOf = (t) => `rehearsal-key-${t}-0000`
const league = JSON.parse(readFileSync(file, "utf8"))
const state = league.data ?? league
for (const g of state.games) g.liveInProgress = false
state.currentSeasonStartedAt = "2026-07-01"
state.seasonTeamSets = [{ id: "set1", from: "2026-07-01", drafting: true, teams: TEAMS.map(([id, name, captain]) => ({ id, name, color: "blue", captain, members: [captain] })), captainKeys: Object.fromEntries(TEAMS.map(([id]) => [id, createHash("sha256").update(keyOf(id)).digest("hex")])) }]
let row = { id: 1, data: state, updated_at: new Date().toISOString() }
const set = () => row.data.seasonTeamSets.at(-1)
const TOKEN = "editor-token", USER = { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated", email: "editor@example.com" }
let handler = null, reads = 0
const down = new Set() // phones with no signal
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }
const server = createServer(async (q, s) => {
  const url = new URL(q.url, "http://x")
  const send = (d, status = 200) => { s.writeHead(status, { ...cors, "content-type": "application/json" }); s.end(d === undefined ? "" : JSON.stringify(d)) }
  if (q.method === "OPTIONS") return send(undefined, 204)
  const chunks = []
  for await (const c of q) chunks.push(c)
  const text = Buffer.concat(chunks).toString(), one = (q.headers.accept ?? "").includes("vnd.pgrst.object")
  if (url.pathname === "/rest/v1/league_state") {
    if (q.method === "GET") { reads++; return send(one ? row : [row]) }
    if (q.method === "PATCH") {
      if (url.searchParams.get("updated_at") !== `eq.${row.updated_at}`) return send([])
      row = { ...row, ...JSON.parse(text) }
      return send([{ updated_at: row.updated_at }])
    }
  }
  if (url.pathname === "/rest/v1/admins") { const ok = (q.headers.authorization ?? "").includes(TOKEN); return send(one ? (ok ? { user_id: USER.id } : null) : ok ? [{ user_id: USER.id }] : []) }
  if (url.pathname === "/auth/v1/user") return (q.headers.authorization ?? "").includes(TOKEN) ? send(USER) : send({ message: "no" }, 401)
  if (url.pathname === "/functions/v1/season-draft") {
    const r = await handler(new Request("http://x/", { method: "POST", headers: { "content-type": "application/json", authorization: q.headers.authorization ?? "" }, body: text }))
    return send(await r.json(), r.status)
  }
  return send(one ? null : [])
})
await new Promise((r) => server.listen(0, "127.0.0.1", r))
const API = `http://127.0.0.1:${server.address().port}`

// The real function's code, with the two things only Deno has standing in.
mkdirSync("node_modules/.cache", { recursive: true })
const dir = mkdtempSync(resolve("node_modules/.cache/season-rehearsal-"))
for (const f of ["seasonDraft.ts", "seasonTrades.ts"]) copyFileSync(`supabase/functions/season-draft/${f}`, join(dir, f))
writeFileSync(join(dir, "index.ts"), readFileSync("supabase/functions/season-draft/index.ts", "utf8").replace("npm:@supabase/supabase-js@2", "@supabase/supabase-js"))
globalThis.Deno = { env: { get: (k) => (k === "SUPABASE_URL" ? API : "rehearsal") }, serve: (f) => { handler = f } }
await (await import("vite")).runnerImport(pathToFileURL(join(dir, "index.ts")).pathname, { configFile: false, logLevel: "error" })

// ── The phones ──
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" }
const site = createServer((q, s) => {
  const f = join(resolve("dist"), decodeURIComponent(q.url.split("?")[0]).replace(/^\/pool-league-next/, ""))
  if (/^(\/pool-league-next)?\/cloud-config\.json/.test(q.url)) { s.writeHead(200, { "content-type": "application/json" }); return s.end(JSON.stringify({ url: API, anonKey: "rehearsal" })) }
  const at = existsSync(f) && !statSync(f).isDirectory() ? f : resolve("dist/index.html")
  s.writeHead(200, { "content-type": TYPES[extname(at)] ?? "application/octet-stream" })
  createReadStream(at).pipe(s)
})
await new Promise((r) => site.listen(0, "127.0.0.1", r))
const base = `http://127.0.0.1:${site.address().port}/`
let failed = 0
const errors = new Set()
const browser = await chromium.launch()
const ph = {}
const open = async (who, hash) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block", bypassCSP: true })
  await ctx.route((u) => !u.toString().startsWith("http://127.0.0.1"), (r) => r.abort())
  await ctx.route((u) => u.toString().startsWith(API), (r) => (down.has(who) ? r.abort() : r.continue()))
  await ctx.addInitScript(([editor, token, user]) => {
    if (editor) localStorage.setItem("pooleanIntelWho", "guest") // a captain opens the link on a phone that has never seen the site
    if (editor) localStorage.setItem("pooleanIntelAuth", JSON.stringify({ access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 1e7, expires_at: Math.floor(Date.now() / 1000) + 1e7, user }))
  }, [who === "editor", TOKEN, USER])
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  p.on("dialog", (d) => d.accept())
  p.on("pageerror", (e) => errors.add(`${who}: ${e.message.slice(0, 200)}`))
  await p.goto(base + hash)
  ph[who] = p
}
const text = (w) => ph[w].evaluate(() => document.body.innerText)
const show = async (name, who, test, ms = 9000) => {
  const t0 = Date.now(), late = new Set(who)
  let last = 0
  while (late.size && Date.now() - t0 < ms) {
    for (const w of [...late]) if (test(await text(w), w)) { late.delete(w); last = Date.now() - t0 }
    if (late.size) await wait(100)
  }
  if (late.size) failed++
  console.log(late.size ? "FAIL" : "ok  ", name, late.size ? `not on ${[...late].join(", ")}` : `${who.length} phones, ${(last / 1000).toFixed(1)} s`)
  if (late.size) { await pic([...late][0], `late-${name.replace(/\W+/g, "-").slice(0, 40)}`); console.log("     ", (await text([...late][0])).replace(/\n+/g, " | ").slice(0, 600)) }
}
const is = (name, got, want) => { const ok = String(got) === String(want); if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, ok ? got : `got ${got}, wanted ${want}`) }
const pic = async (w, name) => { if (shots) { mkdirSync(shots, { recursive: true }); await ph[w].screenshot({ path: join(shots, `${name}-${w}.png`) }) } }
const press = (w, name) => ph[w].getByRole("button", { name }).filter({ visible: true }).first().click()
const CAPS = TEAMS.map((t) => t[0]), ALL = [...CAPS, "editor"]
const nameOf = (id) => state.players.find((p) => p.id === id)?.name ?? id

try {
  await Promise.all([...CAPS.map((t) => open(t, `#/games/teams/set1.${t}.${keyOf(t)}`)), open("editor", "#/games/teams")])
  await show("the page opens for the captains and the editor", ALL, (t) => /The draft/i.test(t), 15000)

  // The lottery: drawn and revealed by the editor, one pick at a time.
  await press("editor", /Draw the lottery/)
  await show("the lottery is drawn, and every captain's phone shows it", CAPS, (t) => /Draft lottery: live/i.test(t), 15000)
  for (const n of ["4th", "3rd", "2nd", "1st"]) { await press("editor", new RegExp(`Reveal the ${n} pick`)); await wait(200) }
  await show("four quick reveals, and every phone has the result", CAPS, (t) => /Lottery result/i.test(t), 15000)
  await wait(2500)

  // The draft. Each captain picks on their turn; one taps when it is not theirs; one loses their signal.
  const picked = () => set().teams.reduce((k, t) => k + t.members.length - 1, 0)
  const clock = () => { const n = set().teams.length, k = picked(), slot = k % n; return set().teams[Math.floor(k / n) % 2 ? n - 1 - slot : slot].id }
  const board = (w) => ph[w].getByRole("list", { name: "Players still to pick" }).getByRole("button")
  let slowest = 0
  for (let k = 0; k < 6; k++) {
    const w = clock(), t0 = Date.now()
    await ph[w].waitForFunction(() => /Your pick for/.test(document.body.innerText), null, { timeout: 15000 })
    slowest = Math.max(slowest, Date.now() - t0)
    await board(w).nth(k % 3).click()
    for (let i = 0; i < 50 && picked() === k; i++) await wait(100)
  }
  is("six picks go in from the captains' phones", picked(), 6)
  is("a captain hears it is their turn within 6 s", slowest < 6000 ? "yes" : `${(slowest / 1000).toFixed(1)} s`, "yes")

  // The editor changes something in the same moments a captain picks: neither may be lost.
  const w = clock(), was = picked(), gone = await board("editor").count()
  await ph[w].waitForFunction(() => /Your pick for/.test(document.body.innerText), null, { timeout: 15000 })
  void gone
  await board(w).first().click(); await wait(150)
  await press("editor", /Done with the draft|Finish the draft/)
  await wait(4000)
  is("the editor finishes the draft just as a captain picks: the pick stays", picked(), was + 1)
  is("and the draft is finished", !!set().drafting, false)
  await show("the editor is not asked whose copy to throw away", ["editor"], (t) => !/Your latest edit is not saved yet/.test(t), 1000)
  await show("trades open on every captain's phone", CAPS, (t) => /Offer a trade as/i.test(t), 15000)
  await pic("red", "trades")

  // Trades: an offer, an answer, and the editor approving one while another captain makes theirs.
  const chip = (w2, id) => ph[w2].getByRole("button", { name: nameOf(id), exact: true }).filter({ visible: true }).first().click()
  const offer = async (from, to) => {
    const a = set().teams.find((t) => t.id === from), b = set().teams.find((t) => t.id === to)
    await ph[from].getByLabel("With").selectOption(to)
    const give = a.members.find((m) => m !== a.captain), get = b.members.find((m) => m !== b.captain)
    await ph[from].locator("div", { hasText: /^You give/ }).last().getByRole("button", { name: nameOf(give), exact: true }).click()
    await ph[from].locator("div", { hasText: /^You get/ }).last().getByRole("button", { name: nameOf(get), exact: true }).click()
    return { give, get, send: () => press(from, /Send the offer/) }
  }
  void chip
  const one = await offer("red", "blue"); await one.send()
  await show("an offer shows on the other captain's phone", ["blue"], (t) => /Accept/.test(t), 14000)
  await press("blue", /Accept/)
  await show("the editor sees it was accepted", ["editor"], (t) => /Approve the trade/.test(t), 25000)
  const two = await offer("gold", "green")
  await two.send(); await wait(150); await press("editor", /Approve the trade/); await wait(5000)
  is("the editor approves a trade as another captain sends an offer: both are kept", set().offers.map((o) => o.status).join(), "approved,open")
  is("the traded players moved", `${set().teams.find((t) => t.id === "blue").members.includes(one.give)} ${set().teams.find((t) => t.id === "red").members.includes(one.get)}`, "true true")
  await show("still no question about whose copy to keep", ["editor"], (t) => !/Your latest edit is not saved yet/.test(t), 1000)
  await pic("editor", "after")
  is("nobody is on two teams", new Set(set().teams.flatMap((t) => t.members)).size, set().teams.flatMap((t) => t.members).length)
} catch (e) {
  failed++
  console.log("FAIL", e.message.slice(0, 900))
  for (const x of ["editor", "red"]) await pic(x, "stopped").catch(() => {})
}
console.log(`      the league was read ${reads} times`)
await browser.close()
site.close(); server.closeAllConnections(); server.close()
rmSync(dir, { recursive: true })
if (errors.size) { failed++; console.log("Script errors:\n" + [...errors].join("\n")) }
console.log(failed ? `${failed} failed` : "all passed")
process.exit(failed ? 1 : 0)
