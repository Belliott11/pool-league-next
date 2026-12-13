import { useEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

// A panel's explanation, kept short at a glance (asked 2026-11-29: "a lot of text in general"): its first two lines, with "More" when it
// runs longer. Works for plain text and for text with links or numbers in it; "More" only shows when the note really is cut off.
export function Hint({ text, className, lines = 2 }: { text: ReactNode; className?: string; lines?: 1 | 2 | 3 }) {
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || open) return
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1)
    // The observer reports the first size itself, once the page has been laid out. Measuring here as well made the first note on a
    // page lay out the whole page early (about 130 ms on a slow phone on the night recap).
    if (typeof ResizeObserver === "undefined") return check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text, open, lines])
  const clamp = lines === 1 ? "line-clamp-1" : lines === 3 ? "line-clamp-3" : "line-clamp-2"
  return (
    <div className={cn("text-sm text-muted-foreground", className)}>
      <p ref={ref} className={cn(!open && clamp)}>
        {text}
      </p>
      {(cut || open) && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-0.5 text-xs font-medium text-foreground underline underline-offset-2">
          {open ? "Less" : "More"}
        </button>
      )}
    </div>
  )
}
