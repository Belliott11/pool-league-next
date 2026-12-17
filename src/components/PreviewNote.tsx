import { Eye } from "lucide-react"
import { setPreview } from "@/lib/preview"

// The line on every card the editor's preview of hidden features shows (preview.ts), so a waiting card is never mistaken for a live one.
export function PreviewNote({ what }: { what?: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-dashed border-accent px-3 py-2 text-xs">
      <Eye aria-hidden className="size-3.5 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="font-semibold">Preview, only you see this.</span> Nothing here saves to the league{what ? `. ${what}` : "."}
      </span>
    </p>
  )
}

/** The bar under the header while the preview is on, with the way out. */
export function PreviewBar() {
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-accent bg-card p-3 text-sm">
      <Eye aria-hidden className="size-4 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        Previewing hidden features. Edits, picks and bets stay on this phone and go when you turn it off.
      </span>
      <button type="button" className="min-h-11 rounded-md border px-3 font-medium hover:bg-muted" onClick={() => setPreview(false)}>
        Turn off
      </button>
    </div>
  )
}
