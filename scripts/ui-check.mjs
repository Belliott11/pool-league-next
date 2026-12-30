// UI check (asked 2026-11-29, ahead of the Poolean merger: "a lot more emphasis on testing the UI/UX so there isn't any weirdness").
// Opens every main page and tab of the built site on phone, tablet and computer sizes, in light and dark, and fails on anything a person
// would see as broken:
//   - the page scrolls sideways (something wider than the screen), naming the elements that stick out
//   - an accessibility failure (axe, WCAG 2.1 AA plus WCAG 2.2's minimum tap-target size), serious or critical
//   - a script error on the page
// It saves a full-page picture of every view to ui-check/ (the CI run keeps them as an artifact) and writes ui-check/report.md.
//
// Run after `npm run build`:  npm run ui-check          (all sizes)
//                             npm run ui-check -- --quick   (one phone size, both themes)
// In a cloud session Node needs NODE_USE_ENV_PROXY=1 and NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt to read the league data.
import { spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { chromium } from "playwright"

const require = createRequire(import.meta.url)
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8")
const ROOT = path.resolve(import.meta.dirname, "..")
const OUT = path.join(ROOT, "ui-check")
const PORT = 4179
const BASE = `http://localhost:${PORT}/pool-league-next/`
const quick = process.argv.includes("--quick")

const SIZES = [
  { name: "phone-small", width: 375, height: 667, mobile: true }, // iPhone SE
  { name: "phone", width: 393, height: 852, mobile: true }, // iPhone 15
  { name: "android", width: 412, height: 915, mobile: true }, // Pixel 7
  { name: "tablet", width: 820, height: 1180, mobile: true }, // iPad Air
  { name: "computer", width: 1280, height: 800, mobile: false },
]
const THEMES = ["light", "dark"]

// A player and a filmed game to visit, from the live league data.
async function samples() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "public/cloud-config.json"), "utf8"))
    const res = await fetch(`${cfg.url}/rest/v1/league_state?select=data&id=eq.1`, { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` }, signal: AbortSignal.timeout(10000) })
    const data = (await res.json())[0]?.data
    const games = (data?.games ?? []).filter((g) => g.scoringEvents?.length && !g.liveInProgress && !g.test)
    const game = games.sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0]
    const counts = new Map()
    for (const g of games) for (const id of [...g.teamA, ...g.teamB]) counts.set(id, (counts.get(id) ?? 0) + 1)
    const player = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
    return { player, game: game?.id, date: game?.date }
  } catch (e) {
    console.warn("Could not read the league data; the player and game pages are skipped.", e.message)
    return {}
  }
}

// Each view: an address, and the tabs on it to step through (every tab is checked as its own view).
function views(s) {
  const v = [
    { name: "games-home", route: "#/games" },
    { name: "stats", route: "#/leaderboard", tabs: true },
    { name: "rules", route: "#/games/rules" },
    { name: "hall-of-fame", route: "#/games/hall" },
    { name: "awards", route: "#/games/awards" },
    { name: "season-teams", route: "#/games/teams" },
    { name: "dream", route: "#/games/dream" },
    { name: "then", route: "#/games/then" },
    { name: "head-to-head", route: "#/games/h2h" },
    { name: "how-it-works", route: "#/games/how" },
    { name: "filming", route: "#/games/filming" },
    { name: "season-preview", route: "#/games/preview" },
  ]
  if (s.player) v.push({ name: "player", route: `#/player/${s.player}`, tabs: true })
  if (s.game) v.push({ name: "game", route: `#/games/game/${encodeURIComponent(s.game)}`, tabs: true })
  if (s.date) v.push({ name: "night-recap", route: `#/games/recap/${s.date}` })
  return v
}

function serve() {
  const p = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { cwd: ROOT, stdio: "ignore" })
  return p
}

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error("The preview server did not start (run npm run build first)")
}

// What sticks out past the right edge, outside anything meant to scroll sideways.
const OVERFLOW = () => {
  const w = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth <= w + 1) return []
  const scrolls = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX
      if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true
    }
    return false
  }
  const out = []
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.right <= w + 1 || scrolls(el)) continue
    const label = `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".") : ""}`
    out.push(`${label} (right edge ${Math.round(r.right)}px of ${w})`)
    if (out.length >= 5) break
  }
  return out.length ? out : [`page is ${document.documentElement.scrollWidth}px wide on a ${w}px screen`]
}

async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {})
  // Scroll through once so cards built on approach are built, then back to the top.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 900) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 40))
    }
    window.scrollTo(0, 0)
  })
  await page.waitForTimeout(250)
}

async function check(page, label, findings) {
  await settle(page)
  const wide = await page.evaluate(OVERFLOW)
  if (wide.length) findings.push({ view: label, kind: "sideways scroll", detail: wide.join("; ") })
  await page.addScriptTag({ content: AXE })
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"], resultTypes: ["violations"] })
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(" ")})`)
  })
  for (const a of axe) findings.push({ view: label, kind: "accessibility", detail: a })
  const file = `${label.replace(/[^a-z0-9-]+/gi, "_")}.png`
  await page.screenshot({ path: path.join(OUT, file), fullPage: true })
}

async function checkRun(browser, size, theme, s, findings) {
  let count = 0
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.mobile, hasTouch: size.mobile, colorScheme: theme, reducedMotion: "reduce", bypassCSP: true }) // reduced motion: axe reads colours after fades, not mid-animation
  await context.addInitScript((t) => {
    try {
      localStorage.setItem("pooleanIntelTheme", t)
      localStorage.setItem("pooleanIntelWho", "guest") // "Just looking": past the first-visit welcome
      localStorage.setItem("pooleanIntelColorHint", "1")
      localStorage.setItem("pooleanIntelHomeTip", "done")
    } catch {
      /* storage blocked */
    }
  }, theme)
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  for (const v of views(s)) {
    const base = `${size.name}-${theme}-${v.name}`
    await page.goto(BASE + v.route, { waitUntil: "domcontentloaded" })
    await page.waitForTimeout(1200)
    if (await page.getByRole("dialog").count()) await page.keyboard.press("Escape")
    if (!v.tabs) {
      await check(page, base, findings)
      count++
      continue
    }
    const names = (await page.getByRole("tab").allInnerTexts()).map((t) => t.trim()).filter(Boolean)
    const seen = new Set()
    for (const name of names.length ? names : [""]) {
      if (seen.has(name)) continue
      seen.add(name)
      if (name) {
        const tab = page.getByRole("tab", { name, exact: true }).first()
        if (!(await tab.isVisible().catch(() => false))) continue
        await tab.click().catch(() => {})
        await page.waitForTimeout(500)
      }
      await check(page, `${base}-${(name || "main").toLowerCase().replace(/\s+/g, "-")}`, findings)
      count++
      if (seen.size >= 12) break
    }
  }
  for (const e of errors) findings.push({ view: `${size.name}-${theme}`, kind: "script error", detail: e })
  await context.close()
  return count
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const s = await samples()
  const server = serve()
  const findings = []
  let count = 0
  try {
    await waitUp()
    const browser = await chromium.launch()
    const sizes = quick ? SIZES.filter((x) => x.name === "phone") : SIZES
    const runs = sizes.flatMap((size) => THEMES.map((theme) => ({ size, theme })))
    // Four sizes-and-themes at a time: each is its own browser context, so they do not share storage or state.
    const queue = [...runs]
    const worker = async () => {
      for (let run = queue.shift(); run; run = queue.shift()) count += await checkRun(browser, run.size, run.theme, s, findings)
    }
    await Promise.all(Array.from({ length: Math.min(4, runs.length) }, worker))
    await browser.close()
  } finally {
    server.kill()
  }
  const lines = [`# UI check`, ``, `${count} views checked (${quick ? "phone only" : SIZES.map((x) => x.name).join(", ")}; light and dark).`, ``]
  if (!findings.length) lines.push("Nothing found.")
  else {
    lines.push(`${findings.length} problem${findings.length === 1 ? "" : "s"}:`, "")
    for (const f of findings) lines.push(`- **${f.kind}**, ${f.view}: ${f.detail}`)
  }
  fs.writeFileSync(path.join(OUT, "report.md"), lines.join("\n") + "\n")
  console.log(lines.join("\n"))
  process.exit(findings.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
