import type { PooleanState } from "./types"

// A player's name by id, "?" for someone not in the league data. Its own file so the stats code Poolean shares can use it.
export function playerName(state: PooleanState, id: string): string {
  return state.players.find((p) => p.id === id)?.name ?? "?"
}
