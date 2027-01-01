// The parties booked in Poolean, laid over the league data as it is read (asked 2027-01-01): opening night is the first party booked for
// the summer, and every booked night reaches the calendar and the reminders, so nobody types a date twice. Poolean shares only when each
// party starts and ends (poolean.net/api/v1/nights), never the address, the notes or who is coming.
//
// The date typed on Set Up Tonight is used when no party is booked. Once the summer has a game, opening night is the night it was played.
// Nothing laid over is saved (`settleNights`). No imports: vite.config.ts uses this file, and the game-alerts function runs a
// byte-for-byte copy (supabase/functions/game-alerts/bookedNights.ts).

/** A booked party as Poolean shares it: when it starts and ends, in milliseconds. */
export interface PartyTimes {
  startsAt: number
  endsAt?: number
}
export interface BookedNight {
  date: string // YYYY-MM-DD, the league's own day
  time?: string // HH:MM
  end?: string
}
type Opening = { date: string; time?: string } | null
interface Data {
  games: { date: string; test?: boolean }[]
  openingNight?: Opening
  typedOpening?: Opening // the editor's own date, while another is laid over it
  bookedNights?: BookedNight[]
}

const TZ = "America/New_York"
const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })

export function nightOf(p: PartyTimes): BookedNight | null {
  if (!p || !(p.startsAt > 0)) return null
  return { date: new Date(p.startsAt).toLocaleDateString("en-CA", { timeZone: TZ }), time: clock(p.startsAt), ...(p.endsAt && p.endsAt > p.startsAt ? { end: clock(p.endsAt) } : {}) }
}

// The league plays outdoors: a party booked for the winter is a night out, not the season's first.
const summer = (date: string) => date.slice(5, 7) >= "05" && date.slice(5, 7) <= "09"

/** The league data with Poolean's booked parties counted. The same object when there is nothing to change. */
export function withNights<T extends Data>(state: T, parties: PartyTimes[]): T {
  const nights = parties.flatMap((p) => nightOf(p) ?? []).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
  const typed = state.openingNight ?? null
  const first = nights.filter((n) => summer(n.date))
  const year = [...(typed?.date ? [typed.date] : []), ...first.map((n) => n.date)].map((d) => d.slice(0, 4)).sort().at(-1)
  const played = year ? state.games.filter((g) => !g.test && (g.date || "").startsWith(year)).map((g) => g.date).sort()[0] : undefined
  const date = year ? (played ?? first.find((n) => n.date.startsWith(year))?.date ?? typed?.date) : undefined
  const time = nights.find((n) => n.date === date)?.time ?? (typed?.date === date ? typed?.time : undefined)
  const moved = date !== typed?.date || time !== typed?.time
  if (!nights.length && !moved) return state
  return { ...state, bookedNights: nights, ...(date && moved ? { typedOpening: typed, openingNight: { date, ...(time ? { time } : {}) } } : {}) }
}

/** The editor types an opening night: kept as their own date while a booked party's is on screen. */
export const typeOpening = <T extends Data>(state: T, opening: Opening): T => ("typedOpening" in state ? { ...state, typedOpening: opening } : { ...state, openingNight: opening })

/** The league data as it is saved: the editor's own date back, and no booked nights. */
export function settleNights<T extends Data>(state: T): T {
  if (!("typedOpening" in state) && !("bookedNights" in state)) return state
  const next = { ...state }
  if ("typedOpening" in next) next.openingNight = next.typedOpening
  delete next.typedOpening
  delete next.bookedNights
  return next
}
