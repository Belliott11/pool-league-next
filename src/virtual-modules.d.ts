// The win-share fit the build works out for the published league data (the winSharesFit plugin in vite.config.ts); null outside a
// build or when the data could not be fetched.
declare module "virtual:win-shares-fit" {
  const fit: { key: string; fit: unknown } | null
  export default fit
}
