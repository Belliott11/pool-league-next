import { useCallback, useEffect, useState } from "react"
import { MessageSquarePlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getClient } from "@/lib/cloud"
import { formatDateDisplay, uid } from "@/lib/format"
import { myPlayerId, useWho } from "@/lib/identity"
import { playerName } from "@/lib/players"
import { previewOn } from "@/lib/preview"
import { answerSuggestion, MAX_SUGGESTION, mySuggestions, openSuggestions, sendSuggestion, sendWords, statusWords, takeBack, type RuleSuggestion, type SuggestionKind } from "@/lib/ruleSuggestions"
import type { Update } from "@/lib/store"
import type { PooleanState } from "@/lib/types"

const day = (at: string) => formatDateDisplay(new Date(at).toLocaleDateString("en-CA"))
const field = "rounded-md border bg-background p-2 text-sm"
const KINDS: { key: SuggestionKind; label: string }[] = [
  { key: "change", label: "Suggest a change" },
  { key: "question", label: "Ask what a rule means" },
]

/** For everyone but the editor: suggest a rule change or ask about a rule, and see the answers to what this phone sent. */
export function SuggestRuleCard({ state, sections }: { state: PooleanState; sections: string[] }) {
  const client = getClient()
  const who = myPlayerId(useWho(), state.players)
  const [kind, setKind] = useState<SuggestionKind>("change")
  const [section, setSection] = useState("")
  const [body, setBody] = useState("")
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState<RuleSuggestion[]>([])
  const refresh = useCallback(() => {
    if (client) void mySuggestions(client).then(setMine)
  }, [client])
  useEffect(refresh, [refresh])
  if (!client) return null
  const send = async () => {
    setBusy(true)
    const r = await sendSuggestion(client, { kind, section, body, author: who })
    setBusy(false)
    setMsg(sendWords(r))
    if (r === "ok") {
      setBody("")
      refresh()
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquarePlus aria-hidden className="size-4" /> Suggest or ask about a rule
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (body.trim() && !busy) void send()
          }}
        >
          <div className="flex flex-wrap gap-2" role="group" aria-label="What to send">
            {KINDS.map((k) => (
              <Button key={k.key} type="button" size="sm" variant="outline" aria-pressed={kind === k.key} className={kind === k.key ? "border-foreground font-bold" : ""} onClick={() => setKind(k.key)}>
                {k.label}
              </Button>
            ))}
          </div>
          <select value={section} onChange={(e) => setSection(e.target.value)} aria-label="Which section" className="h-10 rounded-md border bg-background px-2">
            <option value="">Not sure which section</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <textarea value={body} onChange={(e) => { setBody(e.target.value); setMsg("") }} maxLength={MAX_SUGGESTION} rows={3} className={field} aria-label={kind === "change" ? "The change" : "The question"} placeholder={kind === "change" ? "What should change, and why?" : "What is not clear?"} />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" type="submit" disabled={!body.trim() || busy}>
              {busy ? "Sending" : "Send"}
            </Button>
            <span className="text-xs text-muted-foreground">{who ? `Sent as ${playerName(state, who)}. ` : "Sent without a name. "}Only the league editor sees it.</span>
          </div>
          <p role="status" className="text-xs empty:hidden">{msg}</p>
        </form>
        {mine.length > 0 && (
          <section aria-label="What you sent" className="flex flex-col gap-2">
            <h3 className="font-semibold">What you sent</h3>
            <ul className="flex flex-col gap-2">
              {mine.map((s) => (
                <li key={s.id} className="flex flex-col gap-0.5 rounded-lg border p-2">
                  <span className="break-words">{s.body}</span>
                  <span className="text-xs text-muted-foreground">
                    {[s.section, day(s.at), statusWords[s.status]].filter(Boolean).join(" · ")}
                  </span>
                  {s.reply && <span className="break-words font-medium">{s.reply}</span>}
                  {s.status === "open" && (
                    <button type="button" className="min-h-6 self-start text-xs font-medium text-accent hover:underline" onClick={() => void takeBack(client, s.id).then((ok) => { if (!ok) setMsg("It could not be taken back. Try again."); refresh() })}>
                      Take it back
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  )
}

function Waiting({ state, update, s, sections, onDone }: { state: PooleanState; update: Update; s: RuleSuggestion; sections: string[]; onDone: () => void }) {
  const client = getClient()!
  const [text, setText] = useState("")
  const [section, setSection] = useState(sections.includes(s.section ?? "") ? s.section! : sections[0])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const answer = async (status: "added" | "answered" | "declined") => {
    setBusy(true)
    const t = text.trim()
    const ok = await answerSuggestion(client, s.id, status, t)
    setBusy(false)
    setFailed(!ok)
    if (!ok) return
    if (status === "added") update((st) => ({ ...st, ruleNotes: [...(st.ruleNotes ?? []), { id: uid("rn"), section, text: t, date: new Date().toLocaleDateString("en-CA") }] }))
    onDone()
  }
  return (
    <li className="flex flex-col gap-2 rounded-lg border p-2">
      <span className="break-words font-medium">{s.body}</span>
      <span className="text-xs text-muted-foreground">
        {[s.kind === "question" ? "Question" : "Change", s.author ? playerName(state, s.author) : "No name", s.section, day(s.at)].filter(Boolean).join(" · ")}
      </span>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_SUGGESTION} rows={2} className={field} aria-label="The rule or your reply" placeholder="The rule as it should read, or a reply" />
      <select value={section} onChange={(e) => setSection(e.target.value)} aria-label="Section for the rule" className="h-9 rounded-md border bg-background px-2">
        {sections.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy || !text.trim()} onClick={() => void answer("added")}>
          Add as a rule
        </Button>
        <Button size="sm" variant="outline" disabled={busy || !text.trim()} onClick={() => void answer("answered")}>
          Just reply
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void answer("declined")}>
          Not this time
        </Button>
      </div>
      {failed && <p role="alert" className="text-xs text-destructive">That did not save. Try again.</p>}
    </li>
  )
}

/** For the editor: every suggestion still waiting, each added as a league rule, replied to or turned down. Not while previewing hidden
 *  features, when a rule added here would be thrown away but the answer would be sent. */
export function SuggestionInbox({ state, update, sections }: { state: PooleanState; update: Update; sections: string[] }) {
  const client = getClient()
  const [list, setList] = useState<RuleSuggestion[] | null | undefined>(undefined)
  const refresh = useCallback(() => {
    if (client) void openSuggestions(client).then(setList)
  }, [client])
  useEffect(refresh, [refresh])
  if (!client || previewOn() || list === undefined) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquarePlus aria-hidden className="size-4" /> Suggestions from players
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {list === null ? (
          <div className="flex items-center gap-3">
            <span>They did not load.</span>
            <Button size="sm" variant="outline" onClick={refresh}>
              Try again
            </Button>
          </div>
        ) : list.length === 0 ? (
          <p className="text-muted-foreground">None waiting. Players send them from this page and from Rules in the Poolean app.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map((s) => (
              <Waiting key={s.id} state={state} update={update} s={s} sections={sections} onDone={refresh} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
