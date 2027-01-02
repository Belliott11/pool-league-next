import { readdirSync, readFileSync } from "fs"
import { expect, it } from "vitest"
import { KEYS, restoreSql } from "../../scripts/restore-backup.mjs"

const flow = readFileSync(".github/workflows/backup.yml", "utf8")
const saved = [...flow.matchAll(/get "(\w+)\?select=([^"]+)"/g)].map((m) => [m[1], m[2]])

// A restored row without its owner_hash is refused (bets, fantasy) or locks its player out (RSVP), found by the restore rehearsal on 2026-12-24.
it("the backup saves every column of every table the restore puts back", () => {
  expect(saved.map(([t]) => t).sort()).toEqual(Object.keys(KEYS).sort())
  for (const [t, cols] of saved) expect(cols, t).toBe("*")
})

it("a new table is either backed up or left out on purpose", () => {
  const sql = readdirSync("supabase").filter((f) => f.endsWith(".sql")).map((f) => readFileSync(`supabase/${f}`, "utf8")).join("\n")
  const tables = [...new Set([...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]))]
  const leftOut = ["admins", "award_votes", "challenge_leaders", "challenge_news", "league_state_history", "private_labels", "push_sent", "push_subscriptions", "push_vapid", "rule_suggestions"]
  expect(tables.filter((t) => !leftOut.includes(t)).sort()).toEqual(Object.keys(KEYS).sort())
})

it("the restore is one transaction, keeps the current league data first and refuses an empty backup", () => {
  const row = (n: number) => ({ league_state: [{ id: 1, data: { games: Array.from({ length: n }, () => ({})), players: [] }, updated_at: "2026-12-01", updated_by: "x" }] })
  const sql = restoreSql(row(6))
  expect(sql.startsWith("begin;")).toBe(true)
  expect(sql.trimEnd().endsWith("commit;")).toBe(true)
  expect(sql.indexOf("league_state_history")).toBeLessThan(sql.indexOf("insert into public.league_state ("))
  expect(sql).not.toMatch(/\bdelete\b|\btruncate\b|\bdrop\b/)
  expect(sql).toContain("insert into public.league_state (id, data, updated_at)")
  expect(() => restoreSql(row(0))).toThrow()
})
