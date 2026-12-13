// Same as app.js's formatDateDisplay(): "2026-07-05" -> "Sun, Jul 5"; anything that isn't a plain
// ISO date (legacy text dates) is shown as-is. toLocaleDateString builds a new formatter on every call, which
// added up to tens of ms on a phone for a page of game lists, so one formatter is kept and each date's text
// remembered (2026-12-13); the text is the same.
let shortFmt: Intl.DateTimeFormat | null = null
let longFmt: Intl.DateTimeFormat | null = null
const shortText = new Map<string, string>()
export function formatDateDisplay(dateStr: string | undefined): string {
  if (!dateStr) return "No date"
  const kept = shortText.get(dateStr)
  if (kept !== undefined) return kept
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  const [y, m, d] = dateStr.split("-").map(Number)
  shortFmt ??= new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" })
  const text = shortFmt.format(new Date(y, m - 1, d))
  shortText.set(dateStr, text)
  return text
}

// "2027-06-01" -> "Tue, Jun 1, 2027": for dates far enough ahead that the year matters.
export function formatDateLong(dateStr: string | undefined): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return formatDateDisplay(dateStr)
  const [y, m, d] = dateStr.split("-").map(Number)
  longFmt ??= new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })
  return longFmt.format(new Date(y, m - 1, d))
}

// A sorted list of numbers as text with 1 decimal, except that two neighbours which would show the same text get an
// extra decimal, so a ranking never shows 4.4 above 4.4 with nothing to explain the order.
export function distinctNumbers(values: number[], decimals = 1): string[] {
  const text = values.map((v) => v.toFixed(decimals))
  return values.map((v, i) => {
    const clash = (j: number) => j >= 0 && j < values.length && text[j] === text[i] && values[j] !== v
    return clash(i - 1) || clash(i + 1) ? v.toFixed(decimals + 1) : text[i]
  })
}

export function uid(prefix: string): string {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

// "19:00" -> "7:00 PM"; anything that isn't HH:MM comes back as given.
export function formatTime(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t)
  if (!m) return t
  const h = +m[1]
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`
}

// Rank labels for values already sorted best first: equal values share a rank and are marked, as 1, T2, T2, 4.
export function tiedRanks(values: number[]): string[] {
  return values.map((v) => {
    const first = values.indexOf(v)
    return `${values.filter((x) => x === v).length > 1 ? "T" : ""}${first + 1}`
  })
}

// "A", "A and B", "A, B and C".
export const joinNames = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)

// A number with its sign, rounded to `digits` places: "+1.2", "−0.4", "0.0" (a true minus sign; no sign once it rounds to zero).
export function signed(n: number, digits = 1): string {
  const r = Number(n.toFixed(digits))
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(digits)}`
}
