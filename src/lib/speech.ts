// The browser's own speech recognition, shared by voice scoring and voice stat entry. Not every browser has it.
export type Recognition = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

export const speechEngine = (): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechProblem = (error: string) =>
  error === "not-allowed" || error === "service-not-allowed"
    ? "The microphone is off for this site. Allow it in the browser's settings."
    : error === "no-speech"
      ? "Did not hear anything."
      : "Could not listen just now. Try again."
