import { useLayoutEffect, useRef, type RefObject } from "react"

// Rows glide to their new places when a list is re-sorted (the "FLIP" trick): each child with a `data-flip` key is measured after every
// change, and a row that moved is drawn back where it was and eased to where it is now. A row that was not there before fades in.
// Nothing moves for people who ask for less motion, or the first time the list is drawn.

export function useFlip(list: RefObject<HTMLElement | null>, key: unknown) {
  const last = useRef<Map<string, number> | null>(null)
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const top = el.getBoundingClientRect().top
    const now = new Map<string, number>()
    const rows = [...el.querySelectorAll<HTMLElement>("[data-flip]")]
    for (const r of rows) now.set(r.dataset.flip!, r.getBoundingClientRect().top - top)
    const before = last.current
    last.current = now
    if (!before || typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    for (const r of rows) {
      const was = before.get(r.dataset.flip!)
      const y = now.get(r.dataset.flip!)!
      if (was === undefined) r.animate?.([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "ease-out" })
      else if (Math.abs(was - y) > 1)
        r.animate?.([{ transform: `translateY(${was - y}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
