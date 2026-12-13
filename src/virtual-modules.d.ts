// The win-share fit the build works out for the published league data (the winSharesFit plugin in vite.config.ts); null outside a
// build or when the data could not be fetched.
declare module "virtual:win-shares-fit" {
  const fit: { key: string; fit: unknown } | null
  export default fit
}

// Every game's drama rating for the published league data (drama.ts, `setDramaSeed`), from the same plugin.
declare module "virtual:drama-seed" {
  const seed: import("@/lib/drama").DramaSeed | null
  export default seed
}
