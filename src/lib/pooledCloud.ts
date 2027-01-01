// Poolean's games and booked parties for this site (pooleanGames.ts and bookedNights.ts lay them over the league data): read from Poolean's public list when the page has
// settled and whenever someone comes back to it, and kept on the phone so the next visit has them at once. When Poolean cannot be reached
// the site shows what it had; nothing waits for it.
import { useEffect, useMemo, useState } from "react"
import { withPooled, type PooledRow } from "@/lib/pooleanGames"
import { withNights, type PartyTimes } from "@/lib/bookedNights"
import { startedByItself } from "@/lib/newSeason"
import { realSeasonsInOrder } from "@/lib/real"
import type { PooleanState } from "@/lib/types"

const API = "https://poolean.net/api/v1"
const KEY = "pooleanPooledGames"
const EVERY_MS = 60_000

interface Saved {
  rows: PooledRow[]
  names: Record<string, string>
  nights?: PartyTimes[]
}

/** The last day the old results list covers: Poolean's games up to it are already counted from there. */
export const oldResultsEnd = realSeasonsInOrder()
  .flatMap((s) => s.games)
  .reduce((d, g) => (g.date > d ? g.date : d), "")

const FIELDS = ["id", "date", "created", "order", "teamA", "teamB", "winner", "stats", "statsLive", "target"] as const

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null
    if (s && Array.isArray(s.rows)) return { rows: s.rows, names: s.names ?? {}, nights: Array.isArray(s.nights) ? s.nights : [] }
  } catch {
    /* start with none */
  }
  return { rows: [], names: {} }
}

const get = async (path: string): Promise<unknown> => {
  const res = await fetch(API + path, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`poolean ${res.status}`)
  return res.json()
}

async function fetchPooled(known: Set<string>, kept: PartyTimes[] = []): Promise<Saved> {
  // The parties on their own: when that list cannot be read, the last one stands and the games still count.
  const booked = get("/nights").then((r) => (Array.isArray(r) ? (r as PartyTimes[]) : kept), () => kept)
  const all = (await get("/games?limit=500")) as PooledRow[]
  if (!Array.isArray(all)) throw new Error("poolean games")
  // Only the games the old results do not cover; the day before too, since `created` is in UTC.
  const rows = all.filter((r) => (r.created ?? "").slice(0, 10) > oldResultsEnd).map((r) => Object.fromEntries(FIELDS.map((k) => [k, r[k]])) as unknown as PooledRow)
  const names: Record<string, string> = {}
  if (rows.some((r) => [...(r.teamA ?? []), ...(r.teamB ?? [])].some((id) => !known.has(id))))
    for (const p of (await get("/players")) as { slug?: string; name?: string }[]) if (p.slug && p.name) names[p.slug] = p.name
  return { rows, names, nights: await booked }
}

/** The league data with Poolean's games and booked parties counted, and the new season started once it has a game. The same object while there is nothing to add. */
export function usePooled(state: PooleanState): PooleanState {
  const [saved, setSaved] = useState(load)
  useEffect(() => {
    let last = 0
    let dead = false
    const read = () => {
      if (document.visibilityState === "hidden" || Date.now() - last < EVERY_MS) return
      last = Date.now()
      const known = new Set(state.players.map((p) => p.id))
      fetchPooled(known, load().nights).then(
        (next) => {
          if (dead) return
          const text = JSON.stringify(next)
          setSaved((cur) => (JSON.stringify(cur) === text ? cur : next))
          try {
            localStorage.setItem(KEY, text)
          } catch {
            /* it is fetched again next visit */
          }
        },
        () => {},
      )
    }
    const first = setTimeout(read, 1200)
    const again = setInterval(read, 5 * EVERY_MS)
    document.addEventListener("visibilitychange", read)
    return () => {
      dead = true
      clearTimeout(first)
      clearInterval(again)
      document.removeEventListener("visibilitychange", read)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return useMemo(() => startedByItself(withNights(withPooled(state, saved.rows, oldResultsEnd, saved.names), saved.nights ?? [])), [state, saved])
}
