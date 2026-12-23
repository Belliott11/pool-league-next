// Where to write each dot's name on a scatter so names stay off the dots and off each other: right of the dot, else left, above or below,
// the first that fits inside the box (else the right). Dots are placed in the order given, so list the important ones first.

export interface LabelDot { x: number; y: number; r: number; text: string }
export interface LabelSpot { x: number; y: number; anchor: "start" | "end" | "middle" }

export function labelSpots(dots: LabelDot[], width: number, height: number, font = 12): LabelSpot[] {
  type Box = [number, number, number, number]
  const taken: Box[] = dots.map((d) => [d.x - d.r, d.y - d.r, d.x + d.r, d.y + d.r])
  const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  return dots.map((d, i) => {
    const w = d.text.length * font * 0.56
    const h = font / 2 + 1
    const tries: { spot: LabelSpot; box: Box }[] = [
      { spot: { x: d.x + d.r + 4, y: d.y, anchor: "start" }, box: [d.x + d.r + 3, d.y - h, d.x + d.r + 4 + w, d.y + h] },
      { spot: { x: d.x - d.r - 4, y: d.y, anchor: "end" }, box: [d.x - d.r - 4 - w, d.y - h, d.x - d.r - 3, d.y + h] },
      { spot: { x: d.x, y: d.y - d.r - h - 2, anchor: "middle" }, box: [d.x - w / 2, d.y - d.r - 2 * h - 2, d.x + w / 2, d.y - d.r - 2] },
      { spot: { x: d.x, y: d.y + d.r + h + 2, anchor: "middle" }, box: [d.x - w / 2, d.y + d.r + 2, d.x + w / 2, d.y + d.r + 2 * h + 2] },
    ]
    const ok = tries.find(({ box }) => box[0] >= 0 && box[1] >= 0 && box[2] <= width && box[3] <= height && !taken.some((t, j) => j !== i && hits(box, t))) ?? tries[0]
    taken.push(ok.box)
    return ok.spot
  })
}
