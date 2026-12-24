import { describe, expect, it } from "vitest"
import { VIDEO_CACHED, VIDEO_BUCKET } from "@/lib/clipCuts"
import { filmCuts, filmSource, heldBy } from "@/lib/filmCut"

const url = `${VIDEO_BUCKET}/videos/g/rec.mp4`

describe("cuts for the film viewer", () => {
  it("cuts a play no cut holds, and one cut for two plays a moment apart", () => {
    expect(filmCuts(url, [103, 100, 200], [], {})).toEqual([100, 200])
  })
  it("leaves a play to a clip's cut, listed or about to be made", () => {
    expect(filmCuts(url, [100], ["rec.mp4|95|106"], {})).toEqual([])
    expect(filmCuts(url, [100], ["rec.mp4|95|106|fabc"], {})).toEqual([]) // the same play, followed: never a second cut with its share id
    expect(filmCuts(url, [102], [], { "rec.mp4|95|106": "a.mp4" })).toEqual([])
  })
  it("does not count another play's zoomed cut, another recording's, or one that stops before the basket", () => {
    expect(filmCuts(url, [102], ["rec.mp4|95|106|fabc"], {})).toEqual([102])
    expect(filmCuts(url, [100], ["other.mp4|95|106"], {})).toEqual([100])
    expect(heldBy("rec.mp4", 100, ["rec.mp4|95|100.5"])).toBeNull()
  })
  it("keeps its own cuts in the plan on the next run", () => {
    const first = filmCuts(url, [100, 103, 200], [], {})
    const listed = Object.fromEntries(first.map((t) => [`rec.mp4|${t - 5}|${t + 6}`, "x.mp4"]))
    expect(filmCuts(url, [100, 103, 200], [], listed)).toEqual(first)
  })
  it("plays the cut that shows the most of the play, in the cut's own times, else the recording", () => {
    const listed = { "rec.mp4|90|102": "short.mp4", "rec.mp4|95|106": "own.mp4" }
    expect(filmSource(url, 100, listed)).toEqual({ src: `${VIDEO_CACHED}/own.mp4`, offset: 95, cut: true })
    expect(filmSource(url, 500, listed)).toMatchObject({ src: `${VIDEO_CACHED}/videos/g/rec.mp4`, offset: 0, cut: false })
  })
})
