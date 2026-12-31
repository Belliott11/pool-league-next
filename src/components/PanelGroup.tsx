import { Hint } from "@/components/Hint"
import { ChevronRight } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { IconChip } from "@/components/IconChip"
import { Panel } from "@/components/Panel"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { panelIcon } from "@/lib/panelIcons"

// The stock tab strip is one fixed-height row, so a strip that wraps onto a second line spilled over the text below it.
// These let it grow with its tabs and keep a clear gap before the content.
export const TAB_LIST = { variant: "line" as const, className: "w-full flex-wrap justify-start gap-2 pb-2", style: { height: "auto" } }
// Each view is plain text with room to tap; the open one is bolder with a line under it (no pill, no fill).
export const TAB_TRIGGER = {
  className: "min-h-10 flex-none px-2 py-1.5 data-active:font-semibold data-active:after:bg-primary group-data-[orientation=horizontal]/tabs:after:bottom-0",
  style: { height: "auto" },
}

// A few views of one thing as tabs. Only the open view is built, because the stock panels stay in the page (and visible)
// whatever tab is selected.
export function ViewTabs({ tabs }: { tabs: { value: string; label: string; node: ReactNode; title?: string }[] }) {
  const [active, setActive] = useState(tabs[0].value)
  const current = tabs.find((t) => t.value === active) ?? tabs[0]
  // A view with a title can be jumped to from the panel search, like a tab of PanelGroup.
  const ref = useRef<HTMLDivElement>(null)
  const titled = JSON.stringify(tabs.filter((t) => t.title).map((t) => [t.title, t.value]))
  useEffect(() => {
    const el = ref.current
    const on = (e: Event) => {
      const hit = (JSON.parse(titled) as [string, string][]).find(([t]) => t === (e as CustomEvent<string>).detail)
      if (hit) setActive(hit[1])
    }
    el?.addEventListener("panel-select", on)
    return () => el?.removeEventListener("panel-select", on)
  }, [titled])
  return (
    <Tabs ref={ref} data-group-members={JSON.stringify(tabs.flatMap((t) => t.title ?? []))} value={current.value} onValueChange={(v) => setActive(String(v))} className="gap-4">
      <TabsList {...TAB_LIST}>
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} {...TAB_TRIGGER}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent key={current.value} value={current.value} className="flex min-w-0 flex-col gap-3">
        {current.node}
      </TabsContent>
    </Tabs>
  )
}

export interface GroupTab {
  title: string // the panel's own title, used by search and jump
  label: string // the short tab name
  hint?: string
  tag?: string | null
  node: (opened: number) => ReactNode // `opened` counts how often the group was opened, so charts can draw to their width
}

// Related panels as one panel with a tab each. Only the open tab is built, so each panel's own drawing code runs when its
// tab is shown. A "panel-select" event (from search) switches to the tab for that panel's title.
export function PanelGroup({ title, section, tabs, frame }: { title: string; section: string; tabs: GroupTab[]; frame: "card" | "details" | "flat" }) {
  const [active, setActive] = useState(tabs[0].title)
  const [opened, setOpened] = useState(0)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const on = (e: Event) => {
      const t = (e as CustomEvent<string>).detail
      if (tabs.some((x) => x.title === t)) setActive(t)
    }
    el.addEventListener("panel-select", on)
    return () => el.removeEventListener("panel-select", on)
  }, [tabs])
  const current = tabs.find((t) => t.title === active) ?? tabs[0]
  const body = (
    <Tabs value={current.title} onValueChange={(v) => setActive(String(v))} className="gap-4">
      <TabsList {...TAB_LIST} aria-label={`${title} views`}>
        {tabs.map((t) => (
          <TabsTrigger key={t.title} value={t.title} {...TAB_TRIGGER}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent key={current.title} value={current.title} className="flex min-w-0 flex-col gap-4">
        {current.hint && <Hint key={current.title} text={current.hint} />}
        {current.tag && <Badge variant="secondary" className="self-start">{current.tag}</Badge>}
        {current.node(opened)}
      </TabsContent>
    </Tabs>
  )
  const members = JSON.stringify(tabs.map((t) => t.title))
  // Alone in its section, the section header already names it: no second card around the tabs.
  if (frame === "flat") {
    return (
      <div ref={ref as React.RefObject<HTMLDivElement>} data-group-members={members} data-group={title} data-player-panel={title}>
        {body}
      </div>
    )
  }
  if (frame === "card") {
    return (
      <div ref={ref as React.RefObject<HTMLDivElement>} data-group-members={members} data-group={title}>
        <Panel title={title}>{body}</Panel>
      </div>
    )
  }
  return (
    <details
      ref={ref as React.RefObject<HTMLDetailsElement>}
      className="group scroll-mt-20 rounded-xl border bg-card"
      data-player-panel={title}
      data-group-members={members}
      onToggle={(e) => e.currentTarget.open && setOpened((n) => n + 1)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
        <IconChip icon={panelIcon(tabs[0].title, section)} />
        <h3 className="chyron font-display text-base font-bold">{title}</h3>
      </summary>
      <div className="flex min-w-0 flex-col gap-3 p-4 pt-0">{body}</div>
    </details>
  )
}
