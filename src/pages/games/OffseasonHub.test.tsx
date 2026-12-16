// @vitest-environment node
// Ben, 2026-12-16: "work on cleaning up the app and site". The Explore grid above the hub already has a Season preview tile
// while the hub shows, so the hub does not link to it again.
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { OffseasonHub } from "./OffseasonHub"
import type { PooleanState } from "@/lib/types"

const state = { players: [{ id: "a", name: "Ann" }], games: [], openingNight: { date: "2099-06-01", time: "16:00" } } as unknown as PooleanState
const noop = () => {}

describe("off-season hub", () => {
  it("does not repeat the Season preview link", () => {
    const html = renderToStaticMarkup(<OffseasonHub state={state} onWrapped={noop} onOpenPlayer={noop} onLive={noop} onOpenGame={noop} />)
    expect(html).toContain("Opening night")
    expect(html).not.toContain("#/games/preview")
  })
})
