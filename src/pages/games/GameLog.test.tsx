// @vitest-environment node
// Ben, 2026-12-16: "work on cleaning up the app and site". With no filter on, the games list shows the search box and one
// Filters button: no Clear button and no score chips until they mean something.
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { GameLog } from "./GameLog"
import type { PooleanState } from "@/lib/types"

const state = { players: [{ id: "a", name: "Ann" }], games: [] } as unknown as PooleanState

describe("games list filters", () => {
  it("shows only the search and a Filters button when nothing is filtered", () => {
    const html = renderToStaticMarkup(<GameLog state={state} update={() => {}} onOpen={() => {}} />)
    expect(html).toContain(">Filters<")
    expect(html).not.toContain("Clear")
    expect(html).not.toContain("Someone scored")
    expect(html).not.toContain("Advanced Filters")
  })
})
