import type { SupabaseClient } from "@supabase/supabase-js"
import { deviceKey } from "@/lib/deviceKey"

// Rule suggestions (supabase/ruleSuggestions.sql, asked 2026-12-29): a player who is not an editor suggests a rule change or asks what a
// rule means. Private: a phone sees only what it sent, with the answer; editors see them all on the Rules page. Poolean's Rules tab sends
// to the same list.
export type SuggestionKind = "change" | "question"
export type SuggestionStatus = "open" | "added" | "answered" | "declined"

export interface RuleSuggestion {
  id: number
  kind: SuggestionKind
  section: string | null
  body: string
  author: string | null
  status: SuggestionStatus
  reply: string | null
  at: string
}

export const MAX_SUGGESTION = 400

export const statusWords: Record<SuggestionStatus, string> = { open: "Waiting for an answer", added: "Added to the rules", answered: "Answered", declined: "Not this time" }

export const sendWords = (r: "ok" | "limit" | "no") =>
  r === "ok" ? "Sent. The answer will show here." : r === "limit" ? "That is enough for one day. Try again tomorrow." : "It did not send. Check your connection and try again."

const FIELDS = "id,kind,section,body,author,status,reply,created_at"

export const fromRow = (r: Record<string, unknown>): RuleSuggestion => ({
  id: Number(r.id),
  kind: r.kind === "question" ? "question" : "change",
  section: r.section ? String(r.section) : null,
  body: String(r.body),
  author: r.author ? String(r.author) : null,
  status: r.status as SuggestionStatus,
  reply: r.reply ? String(r.reply) : null,
  at: String(r.created_at),
})

export async function sendSuggestion(client: SupabaseClient, s: { kind: SuggestionKind; section: string; body: string; author: string | null }): Promise<"ok" | "limit" | "no"> {
  const { data, error } = await client.rpc("send_rule_suggestion", { p_kind: s.kind, p_section: s.section, p_body: s.body.trim(), p_author: s.author ?? "", p_key: deviceKey() })
  return !error && (data === "ok" || data === "limit") ? data : "no"
}

/** What this phone sent, newest first. */
export async function mySuggestions(client: SupabaseClient): Promise<RuleSuggestion[]> {
  const { data, error } = await client.rpc("my_rule_suggestions", { p_key: deviceKey() })
  return error || !Array.isArray(data) ? [] : data.map(fromRow)
}

export async function takeBack(client: SupabaseClient, id: number): Promise<boolean> {
  const { data, error } = await client.rpc("take_back_rule_suggestion", { p_id: id, p_key: deviceKey() })
  return !error && data === true
}

/** Everything still waiting, oldest first. Editors only: the database gives anyone else nothing. Null when it could not load. */
export async function openSuggestions(client: SupabaseClient): Promise<RuleSuggestion[] | null> {
  const { data, error } = await client.from("rule_suggestions").select(FIELDS).eq("status", "open").order("created_at")
  return error || !data ? null : data.map(fromRow)
}

/** The editor's answer. False when it did not save. */
export async function answerSuggestion(client: SupabaseClient, id: number, status: Exclude<SuggestionStatus, "open">, reply: string): Promise<boolean> {
  const { data, error } = await client.from("rule_suggestions").update({ status, reply: reply.trim() || null, answered_at: new Date().toISOString() }).eq("id", id).select("id")
  return !error && (data?.length ?? 0) > 0
}
