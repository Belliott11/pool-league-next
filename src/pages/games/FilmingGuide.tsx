import { ChevronLeft, Video } from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cameraReport, type CameraReport } from "@/lib/cameraReport"
import { recordingIsHdr, recordingQuality, videoFacts } from "@/lib/recordingTime"

// "Film a night" (2026-12-30): how to film so clips come out sharp, and a check of a short test video on the phone itself. Nothing is
// uploaded. Every summer 2026 recording arrived shrunk to 720p at about 1 Mbps, and no clip can be sharper than its recording.

function Steps({ title, items }: { title: string; items: string[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
          {items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

function CameraCheck() {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<CameraReport | null>(null)
  async function check(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setReport(null)
    try {
      const [facts, hdr] = await Promise.all([videoFacts(file), recordingIsHdr(file)])
      setReport(cameraReport({ ...facts, hdr, size: file.size }, recordingQuality({ ...facts, size: file.size })))
    } catch {
      setReport({ good: false, title: "Could not read this video", lines: ["Try again, or pick another one."] })
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ""
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-lg">Check your camera</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p>Film 10 seconds, save it to Files the way the last steps below say, then pick it here. It is only looked at on your phone, and never uploaded.</p>
        <input ref={input} type="file" accept="video/*" className="sr-only" aria-label="Pick a test video to check" onChange={(e) => void check(e.target.files?.[0])} />
        <Button type="button" className="h-11 self-start" disabled={busy} onClick={() => input.current?.click()}>
          <Video aria-hidden /> {busy ? "Checking" : "Pick a test video"}
        </Button>
        {report && (
          <div role="status" className={`flex flex-col gap-1 rounded-lg border p-3 ${report.good ? "border-primary" : "border-dashed border-foreground"}`}>
            <p className="font-semibold">{report.title}</p>
            {report.lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function FilmingGuide({ onBack }: { onBack: () => void }) {
  return (
    <div className="anim-page mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Button type="button" variant="ghost" className="h-11 self-start px-3" onClick={onBack}>
        <ChevronLeft aria-hidden /> Back
      </Button>
      <h1 className="font-display text-2xl font-semibold">Film a night</h1>
      <CameraCheck />
      <Steps
        title="Set the iPhone up once"
        items={[
          "Open Settings, Camera, Record Video, and pick 1080p HD at 60 fps.",
          "On the same screen, turn HDR Video off. HDR looks washed out in the clips.",
          "Have about 15 GB free. An hour of film is about 5.5 GB.",
        ]}
      />
      <Steps
        title="On the night"
        items={[
          "Turn the phone sideways, on a tripod or something that will not move.",
          "Put it as high as you can, with both hoops and the whole pool in the picture and the sun behind it.",
          "Plug it in and turn on Do Not Disturb, since a phone call can stop the recording.",
          "Start before the first game and leave it running. Stop only for a long break.",
        ]}
      />
      <Steps
        title="Send the original, not a copy"
        items={[
          "In Photos, open the video, tap Share, then Save to Files. Do not trim it, since the start time places the games.",
          "On the game's page, tap Upload video, then Choose Files, and find it there. Picking it from the photo library sends a smaller copy.",
          "Stay on Wi-Fi with the page open. If it stops, pick the same video again and it carries on from there.",
          "If someone else filmed it, have them AirDrop it or share it from a cloud drive. Sending it as a message shrinks it.",
        ]}
      />
    </div>
  )
}
