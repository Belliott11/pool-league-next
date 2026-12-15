type AuthLike = {
  onAuthStateChange(cb: (event: string) => void): { data: { subscription: { unsubscribe: () => void } } }
}

// Events after which the signed-in account (and so whether it is an editor) may have changed.
const RECHECK = new Set(["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"])

// Rechecks the login only when the account changes. A new token (TOKEN_REFRESHED) is the same account, and
// rechecking on it looped: with the device clock an hour or more fast every token looks expired, so each
// check asked for another token and announced it, until Supabase refused with too many requests and the
// editor was signed out (2026-12-15).
export function watchAuth(auth: AuthLike, evaluate: () => Promise<void>): { unsubscribe: () => void } {
  return auth.onAuthStateChange((event) => {
    if (RECHECK.has(event)) void evaluate()
  }).data.subscription
}
