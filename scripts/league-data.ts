import fs from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "..")

// The live league data as the page reads it, fetched once: for the build's plugins that draw from it (the link preview picture, the calendar
// feed; vite.config.ts) and for scripts/challenge-leaders.mjs.
let leagueData: Promise<unknown> | null = null
export function fetchLeague(): Promise<unknown> {
  leagueData ??= (async () => {
    const cfg = JSON.parse(fs.readFileSync(path.resolve(root, "public/cloud-config.json"), "utf8")) as { url: string; anonKey: string }
    const res = await fetch(`${cfg.url}/rest/v1/league_state?select=data&id=eq.1`, { headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` }, signal: AbortSignal.timeout(8000) })
    const rows = (await res.json()) as { data: unknown }[]
    if (!res.ok || !rows[0]) throw new Error(`league data ${res.status}`)
    // Games logged and parties booked in the Poolean app count here as they do on the page (src/lib/pooleanGames.ts, bookedNights.ts);
    // without them, the league data alone. The new season starts by itself here too (newSeason.ts).
    const { withNights } = await import("../src/lib/bookedNights.ts")
    const { startedByItself } = await import("../src/lib/newSeason.ts")
    type State = Parameters<typeof startedByItself>[0]
    const nights = await fetch("https://poolean.net/api/v1/nights", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .catch((e) => (console.warn(`Poolean's booked parties left out of the build: ${e instanceof Error ? e.message : e}`), []))
    const lay = (s: State) => startedByItself(withNights(s, Array.isArray(nights) ? nights : []))
    try {
      const pooled = await fetch("https://poolean.net/api/v1/games?limit=500", { signal: AbortSignal.timeout(8000) })
      if (!pooled.ok) throw new Error(`poolean games ${pooled.status}`)
      const { withPooled } = await import("../src/lib/pooleanGames.ts")
      const old = JSON.parse(fs.readFileSync(path.resolve(root, "src/data/poolean-seasons.json"), "utf8")) as { seasons: Record<string, { games: { date: string }[] }> }
      const after = Object.values(old.seasons).flatMap((s) => s.games).reduce((d, g) => (g.date > d ? g.date : d), "")
      return lay(withPooled(rows[0].data as State, (await pooled.json()) as Parameters<typeof withPooled>[1], after))
    } catch (e) {
      console.warn(`Poolean's own games left out of the build: ${e instanceof Error ? e.message : e}`)
    }
    return lay(rows[0].data as State)
  })()
  return leagueData
}
