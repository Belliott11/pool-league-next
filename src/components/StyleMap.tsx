import { useMemo } from "react"
import { Hint } from "@/components/Hint"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { labelSpots } from "@/lib/labelSpots"
import { computeLeaderboard } from "@/lib/legacy-core"
import { MIN_GAMES, MIN_SHOTS } from "@/lib/nbaComps"
import { playerShapes, SHORT } from "@/lib/playerShape"
import { playerName } from "@/lib/players"
import type { BoardRow } from "@/lib/scouting"
import { styleMap, styleWords, type Axis } from "@/lib/styleMap"
import type { PooleanState } from "@/lib/types"

// League style map (src/lib/styleMap.ts): a dot a player, similar styles close together, with what each direction means on its edges. A
// view of the Stats page's Matchups block, and on the Player page's Matchups tab before League twins with that player picked out.

const W = 360
const H = 320
const P = 42
const px = (x: number) => W / 2 + x * (W / 2 - P)
const py = (y: number) => H / 2 - y * (H / 2 - P)
const say = (ts: Axis["plus"]) => ts.map((t) => SHORT[t]).join(", ")

export function StyleMapCard({ state, pid, onOpenPlayer }: { state: PooleanState; pid?: string; onOpenPlayer?: (id: string) => void }) {
  const { map, words } = useMemo(() => {
    const shapes = playerShapes(state, computeLeaderboard() as BoardRow[])
    return { map: styleMap(shapes), words: styleWords(shapes) }
  }, [state])
  if (!map || !words || (pid && !map.dots.some((d) => d.id === pid))) return null
  const dots = [...map.dots].sort((a, b) => Number(b.id === pid) - Number(a.id === pid))
  const spots = labelSpots(dots.map((d) => ({ x: px(d.x), y: py(d.y), r: 7, text: playerName(state, d.id) })), W, H, 13)
  const { x, y } = map.axes
  const edge = "fill-muted-foreground"
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display">League style map</CardTitle>
        <Hint className="text-sm" text={<>
          Players who play alike sit close together. It flattens the eight Plays like traits onto one picture and keeps {Math.round(map.kept * 100)}%
          of the differences between players. The words by an arrow say what there is more of that way. Style, not how good. Needs {MIN_GAMES} filmed
          games and {MIN_SHOTS} shots.
        </>} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" className="mx-auto w-full max-w-md rounded-lg border bg-muted/40"
          aria-label={`League style map. ${playerName(state, words.pair[0])} and ${playerName(state, words.pair[1])} play most alike, ${playerName(state, words.loner)} least like anyone.`}>
          <line x1={P / 2} x2={W - P / 2} y1={H / 2} y2={H / 2} stroke="var(--border)" />
          <line x1={W / 2} x2={W / 2} y1={P / 2 + 4} y2={H - P / 2 - 4} stroke="var(--border)" />
          <text x={W / 2} y={14} fontSize={11} textAnchor="middle" className={edge}>↑ {say(y.plus)}</text>
          <text x={W / 2} y={H - 7} fontSize={11} textAnchor="middle" className={edge}>↓ {say(y.minus)}</text>
          {dots.map((d, i) => (
            <g key={d.id} onClick={() => onOpenPlayer?.(d.id)} style={{ cursor: onOpenPlayer ? "pointer" : undefined }}>
              <circle cx={px(d.x)} cy={py(d.y)} r={7} fill={d.id === pid ? "var(--team-b)" : "var(--team-a)"} stroke="var(--card)" strokeWidth={1.5} />
              <text x={spots[i].x} y={spots[i].y} dy="0.35em" textAnchor={spots[i].anchor} fontSize={13} fontWeight={600} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">
                {playerName(state, d.id)}
              </text>
            </g>
          ))}
        </svg>
        <div className="mx-auto -mt-1 flex w-full max-w-md justify-between gap-3 text-xs text-muted-foreground">
          <span>← {say(x.minus)}</span>
          <span className="text-right">{say(x.plus)} →</span>
        </div>
        <p>
          {playerName(state, words.pair[0])} and {playerName(state, words.pair[1])} play most alike. {playerName(state, words.loner)} plays least like anyone else.
        </p>
      </CardContent>
    </Card>
  )
}
