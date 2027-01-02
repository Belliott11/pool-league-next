// Who is in front of each challenge right now, worked out with the site's own code (src/lib/challengeCore.ts) from the live league data,
// for the "passed you" alert. .github/workflows/challenge-leaders.yml runs it every hour and hands the answer to the challenge-alerts function.
//   node scripts/challenge-leaders.mjs         prints {"<challenge id>": "<player id>" or null}
// Nobody's Filters apply: the defaults, as a first visit.
import fs from "node:fs"
import path from "node:path"
import { createServer } from "vite"

const root = path.resolve(import.meta.dirname, "..")
const cfg = JSON.parse(fs.readFileSync(path.join(root, "public/cloud-config.json"), "utf8"))
const res = await fetch(`${cfg.url}/rest/v1/challenges?select=id,season,from_player,to_player,kind,status,starts,created_at&status=eq.accepted`, { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` }, signal: AbortSignal.timeout(10_000) })
if (!res.ok) throw new Error(`challenges ${res.status}`)
const rows = await res.json()
if (!rows.length) {
  console.log("{}")
  process.exit(0)
}
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) }
const server = await createServer({
  configFile: false, root, logLevel: "silent", appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { "@": path.join(root, "src") } },
})
try {
  const { fetchLeague } = await import("./league-data.ts")
  const state = await fetchLeague()
  const core = await server.ssrLoadModule("/src/lib/challengeCore.ts")
  ;(await server.ssrLoadModule("/src/lib/per.ts")).setPaceGames(state.games)
  const all = rows.map(core.readChallenge).filter(Boolean)
  console.log(JSON.stringify(core.challengeLeaders(state, all)))
} finally {
  await server.close()
}
