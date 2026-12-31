/** Rows with a number missing on one side, set apart so a chart can fold them into one line. The league's row (no id) and `keep` stay with
 *  the full ones, and nobody is set apart when no player has both. */
export function splitFew<R extends { id: string | null; from: number | null; to: number | null }>(rows: R[], keep?: string): { full: R[]; few: R[] } {
  const short = (r: R) => r.id !== null && r.id !== keep && (r.from === null || r.to === null)
  if (!rows.some((r) => r.id !== null && !short(r))) return { full: rows, few: [] }
  return { full: rows.filter((r) => !short(r)), few: rows.filter(short) }
}
