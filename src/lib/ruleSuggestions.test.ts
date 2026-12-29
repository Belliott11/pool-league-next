import { readFileSync } from "node:fs"
import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"
import { answerSuggestion, fromRow, MAX_SUGGESTION, openSuggestions, sendSuggestion, statusWords } from "./ruleSuggestions"

const sql = readFileSync("supabase/ruleSuggestions.sql", "utf8")
const rpc = (data: unknown, error: unknown = null) => {
  const calls: [string, Record<string, unknown>][] = []
  return { calls, client: { rpc: async (n: string, a: Record<string, unknown>) => (calls.push([n, a]), { data, error }) } as unknown as SupabaseClient }
}

describe("rule suggestions", () => {
  it("sends trimmed text with the phone's key, and says why when it does not save", async () => {
    const ok = rpc("ok")
    expect(await sendSuggestion(ok.client, { kind: "change", section: "Contact", body: "  No hugs.  ", author: null })).toBe("ok")
    expect(ok.calls[0]).toEqual(["send_rule_suggestion", expect.objectContaining({ p_kind: "change", p_section: "Contact", p_body: "No hugs.", p_author: "" })])
    expect(String(ok.calls[0][1].p_key).length).toBeGreaterThanOrEqual(16)
    const s = { kind: "question" as const, section: "", body: "x", author: "ben" }
    expect(await sendSuggestion(rpc("limit").client, s)).toBe("limit")
    expect(await sendSuggestion(rpc(null, { message: "offline" }).client, s)).toBe("no")
  })
  it("tells a failed load from an empty list, and an answer that changed no row from a saved one", async () => {
    const table = (data: unknown, error: unknown = null) => {
      const q: Record<string, unknown> = { then: (f: (x: unknown) => unknown) => Promise.resolve({ data, error }).then(f) }
      for (const k of ["select", "eq", "order", "update"]) q[k] = () => q
      return { from: () => q } as unknown as SupabaseClient
    }
    expect(await openSuggestions(table(null, { message: "no" }))).toBeNull()
    expect(await openSuggestions(table([]))).toEqual([])
    expect(await answerSuggestion(table([]), 1, "answered", "Yes.")).toBe(false)
    expect(await answerSuggestion(table([{ id: 1 }]), 1, "answered", "Yes.")).toBe(true)
  })
  it("matches the database: the length and the statuses", () => {
    expect(sql).toContain(`length(body) between 1 and ${MAX_SUGGESTION}`)
    expect(sql).toContain(`status in (${Object.keys(statusWords).map((s) => `'${s}'`).join(", ")})`)
    expect(fromRow({ id: "3", kind: "question", section: null, body: "b", author: null, status: "open", reply: null, created_at: "t" })).toEqual({ id: 3, kind: "question", section: null, body: "b", author: null, status: "open", reply: null, at: "t" })
  })
  it("keeps the table closed to visitors", () => {
    expect(sql).toContain("enable row level security")
    expect(sql).not.toMatch(/on public\.rule_suggestions for \w+ to anon/)
  })
})
