// Panels that wait for more film (asked 2026-12-30): most players had 1 to 5 plays behind their number, so it said nothing. Each comes back by
// itself once ENOUGH_PLAYERS players have ENOUGH_PLAYS of what it counts. `rows` is the classic panel's own.

export const ENOUGH_PLAYS = 8
export const ENOUGH_PLAYERS = 4
export const ENOUGH_NIGHTS = 4 // a line over the season with fewer nights is a dash between two dots
const CLOSE_GAMES = 3 // close games before a player's shots in them count here: one game made some rows 0% or 100%
const inClose = (r: { gp: number; attempts: number }) => (r.gp >= CLOSE_GAMES ? r.attempts : 0)
const COUNT: Record<string, (r: never) => number> = {
  "Second-Chance Points Allowed": (r: { situations: number }) => r.situations,
  "Points off Takeaways": (r: { pointsOffTakeaways: { takeaways: number } }) => r.pointsOffTakeaways.takeaways,
  "Forced Turnover Credit": (r: { credit: { strips: number } }) => r.credit.strips, // 2026-12-31
  "Close-Game Shooting": inClose,
  "Close-Game Defense": inClose,
}
const NIGHTS = ["League TS% Over Time"] // rows: a night each
export const WAITING = [...Object.keys(COUNT), ...NIGHTS]

export function enoughFilm(title: string, rows: () => unknown[]): boolean {
  if (NIGHTS.includes(title)) return rows().length >= ENOUGH_NIGHTS
  const n = COUNT[title] as ((r: unknown) => number) | undefined
  return !n || rows().filter((r) => n(r) >= ENOUGH_PLAYS).length >= ENOUGH_PLAYERS
}
