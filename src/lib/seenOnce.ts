import { useEffect, useState, type RefObject } from "react"

// For a one-time reveal: `armed` when this browser can play it (it can tell when things come on screen, and motion is not turned down),
// `seen` from the first time the element is on screen, never back. Until then an armed reveal can hold its element back; unarmed, it simply
// shows at rest.
export const motionOk = () =>
  typeof window !== "undefined" && typeof IntersectionObserver !== "undefined" && !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)

export function useSeenOnce(ref: RefObject<Element | null>, threshold = 0.4) {
  const [armed] = useState(motionOk)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!armed || !el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [armed, ref, threshold])
  return { armed, seen }
}
