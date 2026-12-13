import { describe, expect, it } from "vitest"
import cuts from "@/data/clip-cuts.json"
import { clipCutKey, clipSource, cutKey, cutPath, cutWindow, viaCache, VIDEO_BUCKET } from "@/lib/clipCuts"

describe("clip cuts", () => {
  it("cuts from 5 seconds before to 6 after, or the editor's trim", () => {
    expect(cutWindow({ time: 100 })).toEqual({ start: 95, end: 106 })
    expect(cutWindow({ time: 2, to: 9 })).toEqual({ start: 0, end: 9 })
    expect(cutWindow({ time: 1560, from: 1557.87537, to: 1563.87537 })).toEqual({ start: 1557.88, end: 1563.88 })
  })
  it("keys a cut by the recording's file name and stretch", () => {
    expect(cutKey("https://x.r2.dev/videos/g1/rec.mp4#t=4", { start: 95, end: 106 })).toBe("rec.mp4|95|106")
  })
  it("plays the full recording when there is no cut", () => {
    expect(clipSource("https://x.r2.dev/videos/g1/none.mp4", { time: 100 })).toEqual({ src: "https://x.r2.dev/videos/g1/none.mp4", offset: 0, cut: false, followed: false, loop: null })
  })
  it("gives a followed clip its own key, which changes with the path or the zoom, and a path in cut time", () => {
    const track = [{ t: 100, x: 0.2, y: 0.5 }, { t: 102, x: 0.6, y: 0.5 }]
    const k = clipCutKey("https://x/r.mp4", { time: 100, track, frame: { z: 2 } })
    expect(k).toMatch(/^r\.mp4\|95\|106\|f[0-9a-z]+$/)
    expect(clipCutKey("https://x/r.mp4", { time: 100, track, frame: { z: 1.6 } })).not.toBe(k)
    expect(clipCutKey("https://x/r.mp4", { time: 100, track: [track[0], { t: 102, x: 0.7, y: 0.5 }], frame: { z: 2 } })).not.toBe(k)
    expect(clipCutKey("https://x/r.mp4", { time: 100 })).toBe("r.mp4|95|106")
    const p = cutPath({ time: 100, track, frame: { z: 2 } })!
    expect(p.zoom).toBe(2)
    // The cut starts at 95, before the path: held at its first point, smoothed as the browser camera is (two points smooth to their average).
    expect(p.path[0]).toEqual({ t: 0, x: 0.4, y: 0.5 })
    expect(p.path.at(-1)!.t).toBe(11)
  })
})

describe("light loop copies", () => {
  // The cut listed for a real clip, and a light copy of it listed by the same key (src/data/clip-loops.json, cut-clips.mjs).
  const [key, path] = Object.entries(cuts as Record<string, string>).find(([k]) => !k.includes("|f"))!
  const [file, from, to] = key.split("|")
  const url = `${VIDEO_BUCKET}/videos/g/${file}`
  const clip = { time: Number(from) + 5, from: Number(from), to: Number(to) }
  it("gives a cut's loop copy through the edge cache, at the cut's times", () => {
    const s = clipSource(url, clip, { [key]: path.replace(".mp4", "-loop1.mp4") })
    expect(s.cut).toBe(true)
    expect(s.loop).toBe(viaCache(`${VIDEO_BUCKET}/${path.replace(".mp4", "-loop1.mp4")}`))
    expect(s.offset).toBe(Number(from))
  })
  it("has none for a cut without one, or a clip without a cut", () => {
    expect(clipSource(url, clip, {}).loop).toBeNull()
    expect(clipSource(`${VIDEO_BUCKET}/videos/g/none.mp4`, { time: 100 }, { [key]: "x.mp4" }).loop).toBeNull()
  })
})

describe("viaCache", () => {
  it("plays the bucket's files through the edge cache and leaves other addresses alone", () => {
    expect(viaCache(`${VIDEO_BUCKET}/clips/a/b.mp4`)).toBe("https://poolean.net/v/clips/a/b.mp4")
    expect(viaCache("https://x.r2.dev/videos/g1/none.mp4")).toBe("https://x.r2.dev/videos/g1/none.mp4")
  })
})

describe("a crop without a follow path", () => {
  const c = { time: 100, frame: { z: 2.5, x: 0.3, y: 0.6 } }
  it("is cut in like a follow camera held still", async () => {
    const { cameraOf, cutPath, clipCutKey } = await import("./clipCuts")
    expect(cameraOf(c)).toEqual({ track: [{ t: 100, x: 0.3, y: 0.6 }], zoom: 2.5 })
    const p = cutPath(c)!
    expect(p.zoom).toBe(2.5)
    expect(p.path.every((q) => Math.abs(q.x - 0.3) < 1e-9 && Math.abs(q.y - 0.6) < 1e-9)).toBe(true)
    expect(clipCutKey("https://x/v.mp4", c)).toMatch(/\|f/)
  })
  it("is left alone with no real zoom", async () => {
    const { cameraOf, clipCutKey } = await import("./clipCuts")
    expect(cameraOf({ time: 5, frame: { z: 1, x: 0.5 } })).toBeNull()
    expect(clipCutKey("https://x/v.mp4", { time: 5, frame: { z: 1, x: 0.5 } })).not.toMatch(/\|f/)
  })
})
