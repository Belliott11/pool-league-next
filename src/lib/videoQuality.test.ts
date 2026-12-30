import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cameraReport } from "./cameraReport"
import { viewingUrl, VIDEO_BUCKET, viaCache } from "./clipCuts"
import { hdrIn, recordingQuality } from "./recordingTime"

const MB = 1024 * 1024
const invoke = vi.fn()
vi.mock("./cloud", () => ({
  getClient: () => ({ functions: { invoke }, auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }) } }),
  loadCloudConfig: async () => ({ url: "https://x", anonKey: "k" }),
}))

describe("an upload that stops carries on", () => {
  let store: Record<string, string>, puts: string[], fail: (url: string) => number | null, calls: string[], arrived: Set<number>
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    store = {}
    puts = []
    calls = []
    arrived = new Set()
    fail = () => null
    vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] })
    vi.stubGlobal("XMLHttpRequest", class {
      upload = {} as { onprogress?: (e: object) => void }
      status = 0
      url = ""
      onload?: () => void
      onerror?: () => void
      open(_: string, url: string) { this.url = url }
      setRequestHeader() {}
      send() {
        const bad = fail(this.url)
        if (bad === 0) return void Promise.resolve().then(() => this.onerror?.())
        this.status = bad ?? 200
        if (!bad) (puts.push(this.url), arrived.add(Number(this.url.split("part=")[1])))
        void Promise.resolve().then(() => this.onload?.())
      }
    })
    invoke.mockImplementation(async (_: string, { body }: { body: Record<string, string> }) => {
      calls.push(body.action)
      if (body.action === "mp-create") return { data: { key: "videos/g/a.mov", uploadId: `u${calls.filter((c) => c === "mp-create").length}`, publicUrl: "https://pub/a.mov" }, error: null }
      if (body.action === "mp-sign") return { data: { uploadUrl: `https://r2/${body.uploadId}?part=${body.partNumber}` }, error: null }
      return { data: { ok: true }, error: null }
    })
  })
  afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()))
  const file = (name = "IMG_1.mov") => ({ name, size: 100 * MB, type: "video/quicktime", slice: (a: number, b: number) => ({ size: b - a }) }) as unknown as File
  const run = async <T,>(p: Promise<T>) => {
    const r = p.then((v) => ({ v, e: null as Error | null }), (e: Error) => ({ v: null, e }))
    await vi.runAllTimersAsync()
    return r
  }
  it("sends only what is missing the second time", async () => {
    const { uploadGameVideo } = await import("./video")
    fail = (u) => (u.endsWith("part=5") ? 0 : null)
    expect((await run(uploadGameVideo(file(), "g"))).e).toBeTruthy()
    expect(puts).toHaveLength(4)
    expect(calls).not.toContain("mp-abort")
    fail = () => null
    const seen: number[] = []
    const done = await run(uploadGameVideo(file(), "g", (f) => seen.push(f)))
    expect(done.v).toEqual({ url: "https://pub/a.mov", path: "r2:videos/g/a.mov" })
    expect(puts.map((u) => u.split("part=")[1])).toEqual(["1", "2", "3", "4", "5", "6", "7"])
    expect(calls.filter((c) => c === "mp-create")).toHaveLength(1)
    expect(seen[0]).toBeCloseTo(0.64)
    expect(store).toEqual({})
  })
  it("starts over when the bucket has dropped the parts, and for a different video", async () => {
    const { uploadGameVideo } = await import("./video")
    fail = (u) => (u.endsWith("part=3") ? 500 : null)
    await run(uploadGameVideo(file(), "g"))
    fail = (u) => (u.includes("/u1?") ? 404 : null)
    expect((await run(uploadGameVideo(file(), "g"))).v).toBeTruthy()
    expect(puts.filter((u) => u.includes("/u2?"))).toHaveLength(7)
    fail = (u) => (u.endsWith("part=2") ? 500 : null)
    await run(uploadGameVideo(file(), "g"))
    fail = () => null
    expect((await run(uploadGameVideo(file("IMG_2.mov"), "g"))).v).toBeTruthy()
    expect(calls).toContain("mp-abort")
    expect(puts.filter((u) => u.includes("/u4?"))).toHaveLength(7)
  })
})

describe("checking a camera", () => {
  const f = (over: object) => ({ duration: 10, width: 1920, height: 1080, size: 15e6, hdr: false, ...over })
  const say = (over = {}) => cameraReport(f(over), recordingQuality(f(over)))
  it("passes an original and says what to change otherwise", () => {
    expect(say()).toMatchObject({ good: true, lines: ["1080p at 12 Mbps. An hour of film would be about 5.4 GB."] })
    expect(say({ width: 1280, height: 720, size: 1.3e6 })).toMatchObject({ good: false, title: "This is a shrunken copy" })
    expect(say({ hdr: true }).lines[0]).toMatch(/HDR/)
    expect(say({ width: 1080, height: 1920 }).lines[0]).toMatch(/sideways/)
    expect(say({ width: 0, height: 0 }).title).toMatch(/cannot read/)
  })
  it("reads HDR from the color box", () => {
    const box = (curve: number, last = 0x78) => new Uint8Array([0, 0, 0, 19, 0x63, 0x6f, 0x6c, 0x72, 0x6e, 0x63, 0x6c, last, 0, 9, 0, curve, 0, 9, 0])
    expect(hdrIn(box(18))).toBe(true)
    expect(hdrIn(box(18, 0x63))).toBe(true)
    expect(hdrIn(box(16))).toBe(true)
    expect(hdrIn(box(1))).toBe(false)
  })
})

describe("the lighter copy", () => {
  const url = `${VIDEO_BUCKET}/videos/g/1-IMG.MOV`
  it("plays in place of the original once there is one", () => {
    const list = { "videos/g/1-IMG.MOV": { file: "views/g/1-IMG-w1.mp4" }, "videos/g/old.mp4": { file: null } }
    expect(viewingUrl(url, list)).toBe(`${VIDEO_BUCKET}/views/g/1-IMG-w1.mp4`)
    expect(viewingUrl(`${url}#t=5`, list)).toBe(`${VIDEO_BUCKET}/views/g/1-IMG-w1.mp4#t=5`)
    expect(viewingUrl(`${VIDEO_BUCKET}/videos/g/old.mp4`, list)).toBe(`${VIDEO_BUCKET}/videos/g/old.mp4`)
    expect(viewingUrl(url, {})).toBe(url)
    expect(viewingUrl("https://youtu.be/x", list)).toBe("https://youtu.be/x")
    expect(viaCache(url)).toMatch(/^https:\/\/poolean\.net\/v\//)
  })
})
