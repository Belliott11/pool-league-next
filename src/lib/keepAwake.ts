// Keeps the screen on until the returned function is called, taking the lock again when the page comes back to the front.
type Lock = { release: () => Promise<void> }
export function keepAwake(): () => void {
  let lock: Lock | null = null
  let off = false
  const grab = () => {
    if (off || document.visibilityState !== "visible") return
    void (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Lock> } }).wakeLock
      ?.request("screen")
      .then((l) => (off ? void l.release() : (lock = l)))
      .catch(() => {})
  }
  grab()
  document.addEventListener("visibilitychange", grab)
  return () => {
    off = true
    document.removeEventListener("visibilitychange", grab)
    void lock?.release().catch(() => {})
  }
}
