import type { recordingQuality, VideoFacts } from "./recordingTime"

// What to say about a test video (FilmingGuide): whether it is an original worth filming a night with, and what to change if not.
export type CameraReport = { good: boolean; title: string; lines: string[] }
export function cameraReport(f: VideoFacts & { size: number; hdr: boolean }, q: ReturnType<typeof recordingQuality>): CameraReport {
  if (!q) return { good: false, title: "This browser cannot read the video", lines: ["Many computers cannot open an iPhone original. Check it on the phone that filmed it."] }
  const lines: string[] = []
  if (q.kind === "shrunk") lines.push("Your phone shrank this copy. In Photos, tap Share, then Save to Files, and pick it here through Choose Files.")
  if (q.lines < 1080) lines.push(`It is ${q.lines}p. ${q.kind === "shrunk" ? "If the one from Files is still under 1080p, set" : "Set"} Settings, Camera, Record Video to 1080p HD at 60 fps.`)
  if (f.hdr) lines.push("HDR is on. Turn HDR Video off in Settings, Camera, Record Video, or the colors look washed out.")
  if (f.height > f.width) lines.push("The phone was upright. Turn it sideways so both hoops fit.")
  const hour = `${q.lines}p at ${q.mbps} Mbps. An hour of film would be about ${Math.round((q.mbps * 3600) / 800) / 10} GB.`
  return lines.length ? { good: false, title: q.kind === "shrunk" ? "This is a shrunken copy" : "Almost: change this first", lines: [...lines, hour] } : { good: true, title: "This is a true original. You are ready to film.", lines: [hour] }
}
