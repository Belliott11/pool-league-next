import { useRef } from "react"
import { useSeenOnce } from "@/lib/seenOnce"
import { cn } from "@/lib/utils"

// A night grade that lands like a stamp the first time it comes on screen, and catches the light once for an A. `i` staggers a column of
// them. At rest (motion turned down, or nothing to tell it is on screen) it is just the letter.
export function GradeStamp({ grade, i = 0, className }: { grade: string; i?: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const { armed, seen } = useSeenOnce(el)
  const top = grade.startsWith("A")
  return (
    <span
      ref={el}
      className={cn("inline-block", top && "text-pos", armed && !seen && "opacity-0", seen && "anim-stamp", seen && top && "anim-sheen", className)}
      style={{ "--i": i } as React.CSSProperties}
    >
      {grade}
    </span>
  )
}
