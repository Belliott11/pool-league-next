import { Moon, Palette, Sun } from "lucide-react"
import { useEffect, useState } from "react"
import { buttonVariants } from "@/components/ui/button"

const ACCENTS = [
  { key: "poolean", label: "Poolean (pool blue and gold, the app's own look)", swatch: "#0B63D6" },
  { key: "", label: "Red", swatch: "#e3262e" },
  { key: "violet", label: "Violet", swatch: "#7a5ae0" },
  { key: "blue", label: "Blue", swatch: "#2f74e6" },
  { key: "magenta", label: "Magenta", swatch: "#b83fc4" },
  { key: "ink", label: "Mono", swatch: "#41545b" },
]

// What each color means. The accent is the one a person picks; Team A, Team B and the chart colors follow it.
const KEY = [
  { cls: "bg-primary", name: "Accent", means: "The leader, what is selected, links and buttons" },
  { cls: "bg-pos", name: "Better", means: "Better than average, a good result (blue on the Poolean look)" },
  { cls: "bg-neg", name: "Worse", means: "Worse than average, a bad result (orange on the Poolean look)" },
  { cls: "bg-gold", name: "Gold", means: "First place and awards" },
  { cls: "bg-team-a", name: "Team A", means: "Pool blue on the Poolean look (Team B gold); with the other accents, opposite the accent on the color wheel" },
  { cls: "bg-chart-4", name: "Chart colors", means: "Only to tell lines or players apart; they shift with the accent" },
]

const HINT_KEY = "pooleanIntelColorHint"
const WHO_KEY = "pooleanIntelWho" // set once the visitor has said who they are, or chose Not now (see identity.ts)

// The tip only shows on the home page (not a shared play or a deep link someone followed), and not on the first visit while the
// "Who are you?" card is still up: one thing at a time.
function hintUnseen() {
  try {
    const home = location.hash === "" || location.hash === "#/" || location.hash === "#/games"
    return home && !localStorage.getItem(HINT_KEY) && localStorage.getItem(WHO_KEY) !== null
  } catch {
    return false // storage blocked: never nag, we could not remember the dismissal
  }
}

export function ColorMenu() {
  const [hint, setHint] = useState(hintUnseen)
  function dismissHint() {
    setHint(false)
    try {
      localStorage.setItem(HINT_KEY, "1")
    } catch {
      /* private mode */
    }
  }
  useEffect(() => {
    if (!hint) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismissHint()
    document.addEventListener("keydown", onKey)
    window.addEventListener("hashchange", dismissHint)
    const timer = setTimeout(dismissHint, 8000)
    return () => {
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("hashchange", dismissHint)
      clearTimeout(timer)
    }
  }, [hint])
  const [accent, setAccent] = useState(() => document.documentElement.getAttribute("data-accent") ?? "")
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  function theme(next: boolean) {
    document.documentElement.classList.toggle("dark", next)
    try {
      localStorage.setItem("pooleanIntelTheme", next ? "dark" : "light")
    } catch {
      /* private mode: the choice just won't persist */
    }
    setDark(next)
  }
  function pick(key: string) {
    if (key) document.documentElement.setAttribute("data-accent", key)
    else document.documentElement.removeAttribute("data-accent")
    try {
      localStorage.setItem("pooleanIntelAccent", key)
    } catch {
      /* private mode: the choice just won't persist */
    }
    setAccent(key)
  }
  return (
    <div className="relative max-sm:static">
    <details data-menu className="relative max-sm:static" onToggle={(e) => e.currentTarget.open && hint && dismissHint()}>
      <summary className={`${buttonVariants({ variant: "outline", size: "sm" })} cursor-pointer list-none gap-1.5 [&::-webkit-details-marker]:hidden`}>
        <Palette aria-hidden className="size-4" />
        <span className="max-sm:sr-only">Look</span>
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-72 max-sm:left-4 max-sm:right-4 max-sm:w-auto max-sm:max-h-[75vh] max-sm:overflow-y-auto rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
        <div className="mb-1 font-semibold">Theme</div>
        <div className="mb-3 grid grid-cols-2 gap-2" role="group" aria-label="Theme">
          {([[false, "Light", Sun], [true, "Dark", Moon]] as const).map(([value, label, Icon]) => (
            <button
              key={label}
              type="button"
              aria-pressed={dark === value}
              onClick={() => theme(value)}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg border font-medium ${dark === value ? "border-primary bg-primary text-primary-foreground" : ""}`}
            >
              <Icon aria-hidden className="size-4" /> {label}
            </button>
          ))}
        </div>
        <div className="mb-1 font-semibold">Accent</div>
        <div className="mb-3 flex gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a.label}
              type="button"
              aria-label={a.label}
              title={a.label}
              aria-pressed={accent === a.key}
              onClick={() => pick(a.key)}
              className={`size-7 rounded-full border-2 ${accent === a.key ? "border-foreground" : "border-transparent"}`}
              style={a.key === "poolean" ? { background: "linear-gradient(135deg, #0B63D6 0 58%, #F4B41A 58% 100%)" } : { backgroundColor: a.swatch }}
            />
          ))}
        </div>
        <div className="mb-1 font-semibold">What the colors mean</div>
        <ul className="flex flex-col gap-1.5">
          {KEY.map((k) => (
            <li key={k.name} className="flex items-start gap-2">
              <span className={`mt-1 size-3 shrink-0 rounded-full ${k.cls}`} />
              <span>
                <span className="font-medium">{k.name}</span>
                <span className="text-muted-foreground">: {k.means}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </details>
    {hint && (
      <div role="note" className="absolute right-0 top-full z-10 mt-2 w-60 max-sm:left-4 max-sm:right-4 max-sm:w-auto rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
        <p className="mb-2">Light or dark, an accent color, and what each color means.</p>
        <button type="button" onClick={dismissHint} className={buttonVariants({ size: "sm" })}>
          Got it
        </button>
      </div>
    )}
    </div>
  )
}
