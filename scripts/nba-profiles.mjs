// NBA style profiles for "Plays like" (src/lib/nbaComps.ts), worked out from real stats (Ben, 2026-12-14: "could you do it off of stats?").
//
// Current players only (Ben, 2027-01-02: "make nba players current players"): someone is in when they have played in the season going on now
// (NOW), and is measured on the last three full seasons, so the match is to who they are today. Before that it was careers back to 2000.
//
// Reads Basketball Reference's advanced, per-100-possessions and shooting tables for those seasons (one page every 4 s,
// cached in --cache, default .nba-cache, which git ignores; delete NOW's page to read it again) and writes src/data/nba-profiles.json. Only the derived numbers are kept.
//
// Each trait is measured against the same season's league (player-seasons of MIN_MINUTES or more), so a change in how the league plays does not
// change who a player is: z = (x - season mean) / season spread. A player's profile is the minutes-weighted mean
// of their seasons' z, for anyone with POOL_MINUTES or more qualifying minutes. The traits match the league side in nbaComps.ts:
//   scoring     points per 100 possessions
//   passing     assist %
//   rebounding  rebound %
//   defense     steal %, block % and defensive box plus-minus, averaged (the league side counts steals, blocks and shots allowed)
//   range       share of shots that are 3s
//   rim         share of shots within 3 feet
//   efficiency  true shooting
//   creation    share of made baskets nobody assisted (the league side counts shots off a beaten defender)
//
// Run: node scripts/nba-profiles.mjs [--cache dir]
import fs from "node:fs"
import path from "node:path"

const NOW = 2027 // the season going on, by the year it ends; after a season ends, add one
const LAST = NOW - 1
const FIRST = LAST - 2
const MIN_MINUTES = 1000
const POOL_MINUTES = 2500
const TRAITS = ["scoring", "passing", "rebounding", "defense", "range", "rim", "efficiency", "creation"]

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const cache = arg("--cache", ".nba-cache")
fs.mkdirSync(cache, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function page(year, table) {
  const file = path.join(cache, `${year}_${table}.html`)
  if (fs.existsSync(file) && fs.statSync(file).size > 100000) return fs.readFileSync(file, "utf8")
  for (let i = 0; i < 4; i++) {
    await sleep(4000)
    const res = await fetch(`https://www.basketball-reference.com/leagues/NBA_${year}_${table}.html`, { headers: { "User-Agent": "Mozilla/5.0" } })
    if (res.ok) { const t = await res.text(); fs.writeFileSync(file, t); return t }
    console.error(`${year} ${table}: ${res.status}, waiting`)
    await sleep(30000 * (i + 1))
  }
  throw new Error(`could not fetch ${year} ${table}`)
}

// Rows of the page's main table: { id, name, team, stats }. A traded player's season total row comes first, so the first row wins.
function rows(html) {
  const out = new Map()
  for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
    const idm = tr.match(/data-append-csv="([^"]+)"/)
    if (!idm || out.has(idm[1])) continue
    const cells = {}
    for (const m of tr.matchAll(/<t[dh][^>]*data-stat="([a-z0-9_]+)"[^>]*>([\s\S]*?)<\/t[dh]>/g)) cells[m[1]] = m[2].replace(/<[^>]+>/g, "").trim()
    if (!cells.name_display || cells.name_display === "League Average") continue
    out.set(idm[1], cells)
  }
  return out
}
const num = (s) => (s === undefined || s === "" ? null : Number(s))

const seasons = []
for (let y = FIRST; y <= LAST; y++) {
  const adv = rows(await page(y, "advanced"))
  const per = rows(await page(y, "per_poss"))
  const sh = rows(await page(y, "shooting"))
  const list = []
  for (const [id, a] of adv) {
    const mp = num(a.mp)
    const p = per.get(id)
    const s = sh.get(id)
    if (!mp || mp < MIN_MINUTES || !p || !s) continue
    const fg2 = num(p.fg2_per_poss), fg3 = num(p.fg3_per_poss)
    const ast2 = num(s.pct_ast_fg2), ast3 = num(s.pct_ast_fg3)
    const made = (fg2 ?? 0) + (fg3 ?? 0)
    const assisted = made ? ((fg2 ?? 0) * (ast2 ?? 0) + (fg3 ?? 0) * (ast3 ?? 0)) / made : null
    list.push({
      id, name: a.name_display.replace(/\*$/, ""), mp, year: y,
      raw: {
        scoring: num(p.pts_per_poss), passing: num(a.ast_pct), rebounding: num(a.trb_pct),
        stl: num(a.stl_pct), blk: num(a.blk_pct), dbpm: num(a.dbpm),
        range: num(a.fg3a_per_fga_pct), rim: num(s.pct_fga_00_03), efficiency: num(a.ts_pct),
        creation: assisted === null ? null : 1 - assisted,
      },
    })
  }
  // z against this season's league
  const keys = ["scoring", "passing", "rebounding", "stl", "blk", "dbpm", "range", "rim", "efficiency", "creation"]
  const st = {}
  for (const k of keys) {
    const xs = list.map((r) => r.raw[k]).filter((x) => x !== null && Number.isFinite(x))
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length) || 1
    st[k] = { mean, sd }
  }
  const z = (r, k) => (r.raw[k] === null || !Number.isFinite(r.raw[k]) ? null : (r.raw[k] - st[k].mean) / st[k].sd)
  for (const r of list) {
    const d = [z(r, "stl"), z(r, "blk"), z(r, "dbpm")].filter((x) => x !== null)
    r.z = {
      scoring: z(r, "scoring"), passing: z(r, "passing"), rebounding: z(r, "rebounding"),
      defense: d.length ? d.reduce((a, b) => a + b, 0) / d.length : null,
      range: z(r, "range"), rim: z(r, "rim"), efficiency: z(r, "efficiency"), creation: z(r, "creation"),
    }
  }
  seasons.push(...list)
  console.error(`${y}: ${list.length} player-seasons`)
}

const playing = new Set([...rows(await page(NOW, "advanced"))].filter(([, a]) => num(a.mp) > 0).map(([id]) => id))
console.error(`${playing.size} players have played this season`)
const byPlayer = new Map()
for (const r of seasons) {
  const p = byPlayer.get(r.id) ?? { name: r.name, mp: 0, first: r.year, last: r.year, sum: {}, w: {} }
  p.mp += r.mp
  p.first = Math.min(p.first, r.year)
  p.last = Math.max(p.last, r.year)
  for (const t of TRAITS) if (r.z[t] !== null) { p.sum[t] = (p.sum[t] ?? 0) + r.z[t] * r.mp; p.w[t] = (p.w[t] ?? 0) + r.mp }
  byPlayer.set(r.id, p)
}
const profiles = [...byPlayer].filter(([id]) => playing.has(id)).map(([, p]) => p)
  .filter((p) => p.mp >= POOL_MINUTES && TRAITS.every((t) => p.w[t]))
  .map((p) => ({ name: p.name, years: `${p.first - 1}-${String(p.last).slice(2)}`, p: Object.fromEntries(TRAITS.map((t) => [t, Math.round((p.sum[t] / p.w[t]) * 100) / 100])) }))
  .sort((a, b) => a.name.localeCompare(b.name))
const out = { source: `Basketball Reference, regular seasons ${FIRST - 1}-${String(FIRST).slice(2)} to ${LAST - 1}-${String(LAST).slice(2)}, players who have played in ${NOW - 1}-${String(NOW).slice(2)}`, minMinutes: MIN_MINUTES, poolMinutes: POOL_MINUTES, traits: TRAITS, players: profiles }
fs.writeFileSync("src/data/nba-profiles.json", JSON.stringify(out, null, 0).replace(/\},\{"name"/g, '},\n{"name"') + "\n")
console.error(`wrote ${profiles.length} profiles`)
