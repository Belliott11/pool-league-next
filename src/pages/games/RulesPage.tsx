import { useMemo, useState } from "react"
import { ArrowLeft, Lightbulb, Send, Trash2 } from "lucide-react"
import { ReviewRecord } from "@/components/ReviewRecord"
import { SuggestionInbox, SuggestRuleCard } from "@/components/RuleSuggestions"
import { RuleTrials } from "@/components/RuleTrials"
import { WhatIfRulesCard } from "@/components/WhatIfRules"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateDisplay, uid } from "@/lib/format"
import { useReadOnly } from "@/lib/mode"
import { currentRules } from "@/lib/rulebook"
import { ruleGaps, ruleIdeas, rulesForAdam } from "@/lib/ruleIdeas"
import { shareText } from "@/lib/shareText"
import type { Update } from "@/lib/store"
import type { PooleanState } from "@/lib/types"

// The Rules page at #/games/rules: for the editor, the questions the rulebook leaves open and ideas from the numbers (ruleIdeas.ts, editor
// only since 2026-12-08); then the whole rulebook with the league's own rules added into each section (Poolean's Rules screen also writes them into its stored rulebook for an admin) (state.ruleNotes, shown as rule lines,
// not notes, since 2026-12-08: an answered question becomes part of the rule). Poolean's Rules tab merges the same lines into its rulebook.
// The rulebook itself is Poolean's (Adam's app), copied hourly by scripts/rulebook.mjs.

const normRule = (t: string) => t.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "").toLowerCase()

function AddNote({ section, update, gap, label = "Add a rule here", placeholder }: { section: string; update: Update; gap?: string; label?: string; placeholder?: string }) {
  const [text, setText] = useState("")
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button type="button" className="self-start text-xs font-medium text-accent hover:underline" onClick={() => setOpen(true)}>
        {label}
      </button>
    )
  const save = () => {
    const t = text.trim()
    if (!t) return
    update((s) => ({ ...s, ruleNotes: [...(s.ruleNotes ?? []), { id: uid("rn"), section, text: t, date: new Date().toLocaleDateString("en-CA"), ...(gap ? { gap } : {}) }] }))
    setText("")
    setOpen(false)
  }
  return (
    <div className="flex flex-col gap-1.5">
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={400} rows={2} className="rounded-md border bg-background p-2 text-sm" placeholder={placeholder ?? `A rule for ${section.toLowerCase()}, such as a ruling from a game. It shows as part of this section.`} aria-label={`New rule for ${section}`} />
      <div className="flex gap-2">
        <Button size="sm" onClick={save} disabled={!text.trim()}>
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** A rule the league added (an answered question or the editor's own), shown as a line of its section. The editor can take it out. */
function LeagueRule({ note, editor, update }: { note: NonNullable<PooleanState["ruleNotes"]>[number]; editor: boolean; update?: Update }) {
  return (
    <li>
      {note.text}
      {editor && (
        <button type="button" aria-label="Remove this rule" title={`Added ${formatDateDisplay(note.date)}`} className="ml-1.5 inline-flex size-6 items-center justify-center align-middle text-muted-foreground hover:text-foreground" onClick={() => update!((st) => ({ ...st, ruleNotes: (st.ruleNotes ?? []).filter((x) => x.id !== note.id) }))}>
          <Trash2 className="size-3.5" />
        </button>
      )}
    </li>
  )
}

export function RulesPage({ state, update, onBack, onOpenPlayer }: { state: PooleanState; update?: Update; onBack: () => void; onOpenPlayer?: (id: string) => void }) {
  const editor = !useReadOnly() && !!update
  const rules = currentRules()
  const gaps = useMemo(() => ruleGaps(state), [state])
  const ideas = useMemo(() => ruleIdeas(state), [state])
  const notes = state.ruleNotes ?? []
  const [sent, setSent] = useState("")
  const forAdam = rulesForAdam(state)
  const sections = useMemo(() => (rules?.sections ?? []).map((s) => s.title), [rules])
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Back">
          <ArrowLeft />
        </Button>
        <h2 className="font-display text-2xl font-bold">Rules</h2>
      </div>

      {editor && sections.length > 0 && <SuggestionInbox state={state} update={update!} sections={sections} />}

      {editor && (gaps.length > 0 || ideas.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lightbulb aria-hidden className="size-4 text-gold" /> Make the rules better
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <p className="text-muted-foreground">Only you see this. Answer a question and the answer goes into the rulebook below as a rule in its section, here and in the Poolean app.</p>
            {gaps.length > 0 && (
              <section aria-label="Not in the rulebook yet" className="flex flex-col gap-2">
                <h3 className="font-semibold">Not in the rulebook yet</h3>
                <ul className="flex flex-col gap-2">
                  {gaps.map((g) => (
                    <li key={g.key} className="flex flex-col rounded-lg border border-dashed p-2">
                      <span className="font-medium">{g.topic}</span>
                      <span>{g.ask}</span>
                      {g.why && <span className="text-xs text-muted-foreground">{g.why}</span>}
                      {editor && <div className="mt-1"><AddNote section={g.section} update={update!} gap={g.key} label="Answer it" placeholder={`The rule, as it should read. It is added to ${g.section}.`} /></div>}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">Each one drops off this list once you answer it here or the rulebook answers it.</p>
              </section>
            )}
            {ideas.length > 0 && (
              <section aria-label="What the games say" className="flex flex-col gap-2">
                <h3 className="font-semibold">What the games say</h3>
                <ul className="flex flex-col gap-2">
                  {ideas.map((i) => (
                    <li key={i.key} className="flex flex-col gap-0.5 rounded-lg border p-2">
                      <span className="font-medium">{i.title}</span>
                      <span className="text-muted-foreground">{i.fact}</span>
                      <span>{i.idea}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </CardContent>
        </Card>
      )}

      <RuleTrials state={state} update={editor ? update : undefined} />
      <WhatIfRulesCard state={state} />
      <ReviewRecord state={state} onOpenPlayer={onOpenPlayer} />

      {editor && forAdam && (
        <div className="flex flex-col gap-1.5 rounded-xl border p-3 text-sm">
          <p>
            {notes.length} league {notes.length === 1 ? "rule" : "rules"} added here. They already show in the rulebook on this site and in the Poolean app. To write them into
            the rulebook text Adam keeps in Poolean, send them to him; once he publishes, the copy here is matched up within the hour.
          </p>
          <Button
            variant="outline"
            className="self-start"
            onClick={async () => {
              setSent(await shareText(forAdam))
              setTimeout(() => setSent(""), 2500)
            }}
          >
            <Send aria-hidden /> {sent === "copied" ? "Copied: paste it to Adam" : sent === "failed" ? "Could not share" : sent === "shared" ? "Sent" : "Send these to Adam"}
          </Button>
        </div>
      )}

      {rules && (
        <Card>
          <CardHeader>
            <CardTitle>The rulebook</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            {rules.from && <p className="text-xs text-muted-foreground">This version since {formatDateDisplay(rules.from)}.</p>}
            {rules.sections.map((s) => {
              // A rule Poolean has already written into its rulebook (its Rules screen does that for an admin) is in the text itself, so it
              // is not shown a second time once the copy here catches up.
              const inBook = new Set([...s.lines, ...s.subs.flatMap((x) => x.lines)].map(normRule))
              const mine = notes.filter((n) => n.section.toLowerCase() === s.title.toLowerCase() && !inBook.has(normRule(n.text)))
              return (
                <section key={s.n} aria-label={s.title} className="flex flex-col gap-1.5">
                  <h3 className="font-semibold">
                    {s.n}. {s.title}
                  </h3>
                  {(s.lines.length > 0 || (mine.length > 0 && s.subs.length === 0)) && (
                    <ul className="flex list-disc flex-col gap-0.5 pl-5">
                      {s.lines.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                      {s.subs.length === 0 && mine.map((n) => <LeagueRule key={n.id} note={n} editor={editor} update={update} />)}
                    </ul>
                  )}
                  {s.subs.map((sub) => (
                    <div key={sub.title} className="flex flex-col gap-0.5">
                      <p className="font-medium">{sub.title}</p>
                      <ul className="flex list-disc flex-col gap-0.5 pl-5">
                        {sub.lines.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {s.subs.length > 0 && mine.length > 0 && (
                    <div className="flex flex-col gap-0.5">
                      <p className="font-medium">League rulings</p>
                      <ul className="flex list-disc flex-col gap-0.5 pl-5">
                        {mine.map((n) => <LeagueRule key={n.id} note={n} editor={editor} update={update} />)}
                      </ul>
                    </div>
                  )}
                  {editor && <AddNote section={s.title} update={update!} />}
                </section>
              )
            })}
          </CardContent>
        </Card>
      )}

      {!editor && <SuggestRuleCard state={state} sections={sections} />}
    </div>
  )
}
