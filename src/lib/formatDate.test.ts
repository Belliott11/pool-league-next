import { expect, test } from "vitest"
import { formatDateDisplay, formatDateLong } from "@/lib/format"

// Kept formatters (2026-12-13) must read exactly as a fresh toLocaleDateString did.
test("dates read the same as a fresh toLocaleDateString, again on a second call", () => {
  for (const d of ["2026-07-05", "2026-08-16", "2027-01-01", "2026-12-31"]) {
    const [y, m, day] = d.split("-").map(Number)
    const at = new Date(y, m - 1, day)
    const short = at.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
    const long = at.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })
    expect(formatDateDisplay(d)).toBe(short)
    expect(formatDateDisplay(d)).toBe(short)
    expect(formatDateLong(d)).toBe(long)
  }
  expect(formatDateDisplay(undefined)).toBe("No date")
  expect(formatDateDisplay("July 5")).toBe("July 5")
})
