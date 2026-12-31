import fs from "node:fs"
import { expect, test } from "vitest"
import { LEADERBOARD_DROP } from "@/lib/panelGroups"

test("the charts that were cut stay off the Stats page, and weather waits for enough nights for everyone", () => {
  for (const t of ["Shooter-Quality-Adjusted Defense", "Wide-Open Shooting"]) expect(LEADERBOARD_DROP.has(t)).toBe(true)
  const card = fs.readFileSync(new URL("../components/WeatherCard.tsx", import.meta.url), "utf8")
  expect(card).toContain("if (!w.ready) return null")
})
