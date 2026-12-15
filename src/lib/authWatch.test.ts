import { describe, expect, it } from "vitest"
import { watchAuth } from "./authWatch"

type Listener = (event: string) => void

// A login whose every check asks for a new token and announces it, as when the device clock runs an hour or more fast.
function skewedAuth() {
  const listeners: Listener[] = []
  let refreshes = 0
  return {
    get refreshes() {
      return refreshes
    },
    onAuthStateChange(cb: Listener) {
      listeners.push(cb)
      return { data: { subscription: { unsubscribe: () => listeners.splice(listeners.indexOf(cb), 1) } } }
    },
    async getSession() {
      refreshes++
      if (refreshes < 60) queueMicrotask(() => listeners.forEach((l) => l("TOKEN_REFRESHED")))
      return { data: { session: { user: { id: "u" } } } }
    },
  }
}

describe("watchAuth", () => {
  it("does not recheck the editor on every new token, so a fast clock cannot loop", async () => {
    const auth = skewedAuth()
    const sub = watchAuth(auth, async () => void (await auth.getSession()))
    auth.onAuthStateChange(() => {}) // another listener, like the library's own
    await auth.getSession()
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0))
    sub.unsubscribe()
    expect(auth.refreshes).toBeLessThan(3)
  })

  it("rechecks on sign in, sign out and account changes", async () => {
    const listeners: Listener[] = []
    const auth = {
      onAuthStateChange(cb: Listener) {
        listeners.push(cb)
        return { data: { subscription: { unsubscribe() {} } } }
      },
    }
    const seen: number[] = []
    watchAuth(auth, async () => void seen.push(1))
    for (const e of ["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED", "TOKEN_REFRESHED", "INITIAL_SESSION"]) listeners.forEach((l) => l(e))
    expect(seen.length).toBe(3)
  })
})
