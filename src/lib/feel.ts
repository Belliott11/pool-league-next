// The feel pass (2026-12-16, Ben: "do all", carried over from Poolean's): answers pulse where they land, a card grows into the page it
// opens, and a big reveal dims the screen around it for a moment. Each stands still with reduced motion.

export type Rect = { x: number; y: number; w: number; h: number }

/** How long a tapped card's place counts: a tap and its page opening are a frame or two apart, anything later is something else. */
export const FRESH_MS = 700
/** The smallest the page starts at, so a small tile does not open from a speck. */
export const MIN_SCALE = 0.6

let origin: { rect: Rect; at: number } | null = null

export function noteOrigin(rect: Rect, now = Date.now()): void {
  origin = { rect, at: now }
}

/** The card's place if it was tapped just now, once; null otherwise. */
export function takeOrigin(now = Date.now()): Rect | null {
  const o = origin
  origin = null
  if (!o || now - o.at > FRESH_MS) return null
  return o.rect
}

/** Where the page starts: its middle on the card's middle, scaled to the card's width (never under MIN_SCALE). */
export function growStart(rect: Rect, screen: { w: number; h: number }): { dx: number; dy: number; scale: number } | null {
  if (![rect.x, rect.y, rect.w, rect.h, screen.w, screen.h].every(Number.isFinite) || rect.w <= 0 || rect.h <= 0 || screen.w <= 0 || screen.h <= 0) return null
  return { dx: rect.x + rect.w / 2 - screen.w / 2, dy: rect.y + rect.h / 2 - screen.h / 2, scale: Math.min(1, Math.max(MIN_SCALE, rect.w / screen.w)) }
}

function still(): boolean {
  return typeof window === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** Notes where any `[data-grow]` card sits as the finger lands. Once, from App. */
export function installGrow(): () => void {
  const on = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.("[data-grow]")
    if (!el) return
    const r = el.getBoundingClientRect()
    noteOrigin({ x: r.left, y: r.top, w: r.width, h: r.height })
  }
  document.addEventListener("pointerdown", on, true)
  return () => document.removeEventListener("pointerdown", on, true)
}

/** Grows `page` out of the card tapped just now, if there was one. Call once the new view is drawn and scrolled to the top. */
export function growPage(page: HTMLElement | null): void {
  const rect = takeOrigin()
  if (!page || !rect || still() || typeof page.animate !== "function") return
  const s = growStart(rect, { w: window.innerWidth, h: window.innerHeight })
  if (!s) return
  const box = page.getBoundingClientRect()
  page.style.transformOrigin = `${window.innerWidth / 2 - box.left}px ${window.innerHeight / 2 - box.top}px`
  page.animate(
    [
      { transform: `translate(${s.dx}px, ${s.dy}px) scale(${s.scale})`, opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  )
}

/** Pulse to confirm: the element swells to 106% and a ring in the accent spreads from its edge and fades. */
export function pulse(el: Element | null | undefined): void {
  if (!el || still() || typeof (el as HTMLElement).animate !== "function") return
  const ring = "var(--primary)"
  ;(el as HTMLElement).animate(
    [
      { transform: "scale(1)", boxShadow: `0 0 0 0 color-mix(in oklab, ${ring} 55%, transparent)` },
      { transform: "scale(1.06)", offset: 0.25 },
      { transform: "scale(1)", boxShadow: `0 0 0 12px color-mix(in oklab, ${ring} 0%, transparent)` },
    ],
    { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  )
}

/** Stage the focus: everything around `el` dims for about a second and a half, then comes back. Never takes a touch. */
export function spotlight(el: Element | null | undefined): void {
  if (!el || still()) return
  const r = el.getBoundingClientRect()
  if (!r.width || !r.height) return
  const pad = 10
  const hole = document.createElement("div")
  hole.setAttribute("aria-hidden", "true")
  Object.assign(hole.style, {
    position: "fixed", left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`,
    borderRadius: "14px", boxShadow: "0 0 0 200vmax rgba(4,10,24,0.55)", pointerEvents: "none", zIndex: "90", opacity: "0",
  })
  document.body.appendChild(hole)
  const a = hole.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1750, easing: "ease-in-out" })
  a.onfinish = () => hole.remove()
  a.oncancel = () => hole.remove()
}
