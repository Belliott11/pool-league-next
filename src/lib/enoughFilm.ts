// Panels that wait for more film (asked 2026-12-30): most players had 1 to 5 plays behind their number, so it said nothing. Each comes back by
// itself once ENOUGH_PLAYERS players have ENOUGH_PLAYS of what it counts. `rows` is the classic panel's own.

export const ENOUGH_PLAYS = 8
export const ENOUGH_PLAYERS = 4
const COUNT: Record<string, (r: never) => number> = {
  "Second-Chance Points Allowed": (r: { situations: number }) => r.situations,
  "Points off Takeaways": (r: { pointsOffTakeaways: { takeaways: number } }) => r.pointsOffTakeaways.takeaways,
}
export const WAITING = Object.keys(COUNT)

export function enoughFilm(title: string, rows: () => unknown[]): boolean {
  const n = COUNT[title] as ((r: unknown) => number) | undefined
  return !n || rows().filter((r) => n(r) >= ENOUGH_PLAYS).length >= ENOUGH_PLAYERS
}
