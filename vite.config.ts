import fs from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

const BASE = "/pool-league-next/"
const SITE = "https://intel.poolean.net/" // the public address links and previews use (src/lib/site.ts)
const VIDEO_HOST = "https://poolean.net/v" // the video bucket through Adam's edge cache (VIDEO_CACHED in src/lib/clipCuts.ts)
const VIDEO_BUCKET = "https://pub-fe959ca0159c462e9b4e69082ac20db5.r2.dev" // the bucket's own address, still in saved league data

// One small page per shareable clip (src/data/clip-shares.json, written by npm run cut-clips), at clip/<id>.html. It carries the title
// and picture a group chat shows for the link, and sends a visitor straight on to the clip on the site.
function clipPages(): Plugin {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  return {
    name: "clip-pages",
    apply: "build",
    generateBundle() {
      const shares = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "src/data/clip-shares.json"), "utf8")) as Record<string, { key: string; title: string; poster: string }>
      const cuts = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "src/data/clip-cuts.json"), "utf8")) as Record<string, string>
      for (const [id, s] of Object.entries(shares)) {
        const to = `../#/games/clip/${id}`
        const video = cuts[s.key] ? `\n<meta property="og:video" content="${VIDEO_HOST}/${esc(cuts[s.key])}">\n<meta property="og:video:type" content="video/mp4">` : ""
        this.emitFile({
          type: "asset",
          fileName: `clip/${id}.html`,
          source: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(s.title)} | Poolean Intel</title>
<meta property="og:site_name" content="Poolean Intel">
<meta property="og:title" content="${esc(s.title)}">
<meta property="og:description" content="A play from the backyard pool basketball league.">
<meta property="og:url" content="${SITE}clip/${id}.html">
<meta property="og:type" content="video.other">
<meta property="og:image" content="${VIDEO_HOST}/${esc(s.poster)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="675">${video}
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)})</script>
</head>
<body><a href="${to}">Watch the play</a></body>
</html>
`,
        })
      }
    },
  }
}

// Every clip list in one file at clip-data.json, for the Poolean app: it reads this when it opens, so new cuts, pictures, vertical videos,
// reels and captions reach phones the night they are made, without a new copy of shared/stats (its bundled copy is the fallback).
// The keys match the file names in src/data. GitHub Pages sends it with CORS open, so Poolean's web build can read it too.
const CLIP_DATA = ["viewing-copies", "clip-cuts", "clip-loops", "clip-shares", "clip-posters", "mixtapes", "night-reels", "trailer", "clip-captions"]
function clipData(): Plugin {
  return {
    name: "clip-data",
    apply: "build",
    generateBundle() {
      const out: Record<string, unknown> = { v: 1, at: new Date().toISOString() }
      for (const f of CLIP_DATA) out[f] = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, `src/data/${f}.json`), "utf8"))
      this.emitFile({ type: "asset", fileName: "clip-data.json", source: JSON.stringify(out) })
    },
  }
}

// The link preview picture (scripts/og-image.mjs), made from the current league data on each build and saved as og/<date>.png, so chat apps
// that cache by address pick up a new one each day. If the data cannot be fetched, the page keeps the plain icon.
// The live league data, fetched once per build for the plugins that draw from it (the link preview picture, the calendar feed).
let leagueData: Promise<unknown> | null = null
function fetchLeague(): Promise<unknown> {
  leagueData ??= (async () => {
    const cfg = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "public/cloud-config.json"), "utf8")) as { url: string; anonKey: string }
    const res = await fetch(`${cfg.url}/rest/v1/league_state?select=data&id=eq.1`, { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` }, signal: AbortSignal.timeout(8000) })
    const rows = (await res.json()) as { data: unknown }[]
    if (!res.ok || !rows[0]) throw new Error(`league data ${res.status}`)
    // Games logged and parties booked in the Poolean app count here as they do on the page (src/lib/pooleanGames.ts, bookedNights.ts);
    // without them, the league data alone. The new season starts by itself here too (newSeason.ts).
    const { withNights } = await import("./src/lib/bookedNights.ts")
    const { startedByItself } = await import("./src/lib/newSeason.ts")
    type State = Parameters<typeof startedByItself>[0]
    const nights = await fetch("https://poolean.net/api/v1/nights", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .catch((e) => (console.warn(`Poolean's booked parties left out of the build: ${e instanceof Error ? e.message : e}`), []))
    const lay = (s: State) => startedByItself(withNights(s, Array.isArray(nights) ? nights : []))
    try {
      const pooled = await fetch("https://poolean.net/api/v1/games?limit=500", { signal: AbortSignal.timeout(8000) })
      if (!pooled.ok) throw new Error(`poolean games ${pooled.status}`)
      const { withPooled } = await import("./src/lib/pooleanGames.ts")
      const old = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "src/data/poolean-seasons.json"), "utf8")) as { seasons: Record<string, { games: { date: string }[] }> }
      const after = Object.values(old.seasons).flatMap((s) => s.games).reduce((d, g) => (g.date > d ? g.date : d), "")
      return lay(withPooled(rows[0].data as State, (await pooled.json()) as Parameters<typeof withPooled>[1], after))
    } catch (e) {
      console.warn(`Poolean's own games left out of the build: ${e instanceof Error ? e.message : e}`)
    }
    return lay(rows[0].data as State)
  })()
  return leagueData
}

// The classic win-share fit and every game's drama rating for the published league data (src/lib/buildSeeds.ts), worked out once here
// so a first visit does not spend a phone's time on them (about half a second for the fit, up to a tenth for the dramas). The page
// imports them as `virtual:win-shares-fit` and `virtual:drama-seed` and uses each only while it was made from the same data; without
// the league data (or outside a build) both are null and the page works them out as before.
function buildSeeds(): Plugin {
  // What the build works out once for the published league data (src/lib/buildSeeds.ts) and the page module that ships each part.
  const PARTS: Record<string, "fit" | "drama"> = { "virtual:win-shares-fit": "fit", "virtual:drama-seed": "drama" }
  let build = false
  let seeds: Promise<{ fit: unknown; drama: unknown } | null> | null = null
  const work = async (warn: (m: string) => void) => {
    try {
      const data = await fetchLeague()
      const { createServer } = await import("vite")
      const store = new Map<string, string>()
      const g = globalThis as { localStorage?: unknown }
      const had = g.localStorage
      g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }
      const server = await createServer({
        configFile: false,
        root: import.meta.dirname,
        logLevel: "silent",
        appType: "custom",
        server: { middlewareMode: true, hmr: false, ws: false },
        optimizeDeps: { noDiscovery: true, include: [] },
        resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
        plugins: [{ name: "no-seeds-yet", resolveId: (i) => (i in PARTS ? "\0" + i : null), load: (i) => (i.slice(1) in PARTS ? "export default null" : null) }],
      })
      try {
        const mod = (await server.ssrLoadModule("/src/lib/buildSeeds.ts")) as { seedsFor: (d: unknown) => { fit: unknown; drama: unknown } }
        return mod.seedsFor(data)
      } finally {
        await server.close()
        g.localStorage = had
      }
    } catch (e) {
      warn(`Win-share fit and drama not shipped: ${e instanceof Error ? e.message : e}`)
      return null
    }
  }
  return {
    name: "build-seeds",
    configResolved(c) {
      build = c.command === "build" && !process.env.VITEST
    },
    resolveId: (id) => (id in PARTS ? "\0" + id : null),
    async load(id) {
      const part = id.startsWith("\0") ? PARTS[id.slice(1)] : undefined
      if (!part) return null
      if (!build) return "export default null"
      seeds ??= work((m) => this.warn(m))
      const s = await seeds
      return `export default ${JSON.stringify(s?.[part] ?? null)}`
    },
  }
}

// nights.ics: every upcoming game night as a calendar feed (src/lib/calendar.ts), so a subscribed phone picks up new nights. Rebuilt on every
// deploy, which also runs daily. Without the league data it writes an empty calendar rather than leave the address broken.
function nightsFeed(): Plugin {
  let ics = ""
  return {
    name: "nights-feed",
    apply: "build",
    async buildStart() {
      const cal = await import("./src/lib/calendar.ts")
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })
      try {
        ics = cal.icsFor(cal.gameNights((await fetchLeague()) as Parameters<typeof cal.gameNights>[0], today))
      } catch (e) {
        ics = cal.icsFor([])
        this.warn(`Calendar feed written empty: ${e instanceof Error ? e.message : e}`)
      }
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "nights.ics", source: ics })
    },
  }
}

function ogImage(): Plugin {
  let file: string | null = null
  let png: Buffer | null = null
  return {
    name: "og-image",
    apply: "build",
    async buildStart() {
      try {
        const data = await fetchLeague()
        const og = await import("./scripts/og-image.mjs")
        png = og.renderOg(data)
        file = `og/${og.cherryHillDate(new Date())}.png`
      } catch (e) {
        this.warn(`Link preview picture skipped, keeping the icon: ${e instanceof Error ? e.message : e}`)
      }
    },
    transformIndexHtml(html) {
      if (!file) return html
      return html
        .replace(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${SITE}${file}" />`)
        .replace(/<meta property="og:image:width" content="\d+" \/>/, `<meta property="og:image:width" content="1200" />`)
        .replace(/<meta property="og:image:height" content="\d+" \/>/, `<meta property="og:image:height" content="630" />`)
        .replace(/<meta name="twitter:card" content="summary" \/>/, `<meta name="twitter:card" content="summary_large_image" />`)
    },
    generateBundle() {
      if (file && png) this.emitFile({ type: "asset", fileName: file, source: png })
    },
  }
}

// The page's Content Security Policy, as a meta tag (GitHub Pages cannot send headers), in built pages only: the dev server runs
// inline scripts. Code runs only from the site itself; data goes only to Supabase, the video bucket, R2 uploads and the weather API.
// Pictures and videos may come from any https host (an editor can link a recording from anywhere). frame-ancestors and reporting
// need a real header, so they are not here.
const SUPABASE = "https://cthhlwvhmpvthpkivwps.supabase.co"
export const CSP = [
  "default-src 'self'",
  // YouTube's player API (live streams) and Cloudflare's visitor analytics, which Cloudflare adds to intel.poolean.net itself.
  "script-src 'self' https://www.youtube.com https://s.ytimg.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self' ${SUPABASE} ${SUPABASE.replace("https:", "wss:")} https://poolean.net ${VIDEO_BUCKET} https://*.r2.cloudflarestorage.com https://api.open-meteo.com https://cloudflareinsights.com`,
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ")

function securityHeaders(): Plugin {
  return {
    name: "security-meta",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace(
        "<meta charset=\"UTF-8\" />",
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: BASE,
  plugins: [react(), tailwindcss(), clipPages(), clipData(), ogImage(), nightsFeed(), buildSeeds(), securityHeaders()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
})
