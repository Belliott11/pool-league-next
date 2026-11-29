import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Adam's "vcx" rules (Poolean's docs/PHILOSOPHY.md, "Avoiding the vibe-coded look"): no ovular pills of any kind (a chip, tag,
// toggle or tab whose ends are half circles), and no small uppercase letterspaced labels. Progress bars, dots, avatars, round
// icon buttons and a filled count badge (the Filters count) keep their round ends on purpose.

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) files(p, out)
    else if (/\.(tsx|css)$/.test(name) && !/\.test\./.test(name)) out.push(p)
  }
  return out
}
const all = files(join(__dirname, "..")).map((p) => ({ p, text: readFileSync(p, "utf8") }))
const ALLOWED_PILL = ["FiltersMenu.tsx"]

describe("vcx", () => {
  it("no pill-shaped chip, tag, toggle or tab", () => {
    const hits: string[] = []
    for (const { p, text } of all) {
      if (ALLOWED_PILL.some((a) => p.endsWith(a))) continue
      text.split("\n").forEach((l, i) => {
        if (/rounded-(full|4xl)/.test(l) && /\b(px-\d|pr-2\.5)/.test(l)) hits.push(`${p}:${i + 1}`)
      })
      for (const m of text.matchAll(/([^{}]+)\{([^{}]*border-radius:\s*999px[^{}]*)\}/g)) {
        const sel = m[1].split("*/").pop()!.trim()
        if (/padding:\s*[^0;]/.test(m[2]) && /(chip|tag|badge|pill|link)\b/.test(sel)) hits.push(`${p}: ${sel.slice(-60)}`)
      }
    }
    expect(hits).toEqual([])
  })

  it("no small uppercase letterspaced labels", () => {
    const hits: string[] = []
    for (const { p, text } of all) {
      text.split("\n").forEach((l, i) => {
        if (/text-xs[^"`]*\buppercase\b[^"`]*tracking-|text-xs[^"`]*tracking-[^"`]*\buppercase\b/.test(l)) hits.push(`${p}:${i + 1}`)
      })
    }
    expect(hits).toEqual([])
  })
})
