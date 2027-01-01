import { readdirSync, readFileSync } from "fs"
import { join } from "path"
import { expect, it } from "vitest"

// Nobody dribbles in pool basketball (Ben, 2027-01-01), so no text on the site may say it.
it("nothing on the site says dribble", () => {
  const files = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.(tsx?|json)$/.test(f) && !/\.test\.tsx?$/.test(f))
  expect(files.length).toBeGreaterThan(100)
  expect(files.filter((f) => /dribbl/i.test(readFileSync(join("src", f), "utf8")))).toEqual([])
})
