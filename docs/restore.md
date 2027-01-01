# Putting the league data back

**First, the quick way.** The database keeps the last 200 versions of the league data by itself, and one a day for a year. Signed in as the editor on
intel.poolean.net, open the account menu, "Past versions", and pick one. Use this for a bad save or a game deleted by mistake.

**From a nightly backup**, when the history is no help or other tables were lost too:

1. On GitHub, Actions, "Back up league data", open the run for the night you want, and download its artifact (kept 30 days). Unzip it.
   Every night's copy has already been put back into a throwaway database on GitHub; a red run means that one failed.
2. Practise first. This builds a throwaway database on your own computer and touches nothing online:
   `node scripts/restore-rehearsal.mjs <folder>`
3. Make the restore file: `node scripts/restore-backup.mjs <folder> > restore.sql`. To put back only some tables, name them after the
   folder, for example `league_state`.
4. In Supabase, the SQL editor, paste the file and run it. It is all or nothing: if any count comes out wrong, nothing changes. It saves
   the league data as it is now into the history first. It removes nothing, and a pick or reply changed since the backup is kept.
5. Open the site and check the number of games and players.

**If the whole Supabase project is gone:** make a new one, run the files in `supabase/` (the order is `FILES` in
`scripts/restore-rehearsal.mjs`), restore as above, make the editor account again (docs/cloud-setup.md), deploy the functions in
`supabase/functions`, and put the new address and key in `public/cloud-config.json`. Poolean reads the same address.

**Not in the backup:** private labels, rule suggestions (an accepted one is a league rule by then), the secret award ballots (only an open vote matters), the phones signed up for alerts (each turns
alerts on again), and the editor's sign-in. The videos are in the R2 bucket, not here; see below.

## Putting the videos back

The game recordings have a second copy in the private repository `Belliott11/pool-league-videos`, made and checked every night. Clips,
mixtapes, reels and pictures have none: they are cut from the recordings.

1. Download the recordings from that repository's "recordings" release, and upload each to the `pooleanintel` bucket under its `key` in
   `recordings.json`. Same names, so every game and clip finds them again.
2. If the bucket is new and has another public address, change it in `VIDEO_BUCKET` (`src/lib/clipCuts.ts` and `vite.config.ts`), in the
   recordings' addresses in the league data (`masterVideos`), in the `video-sign` function's settings, and in Adam's Worker that serves
   `poolean.net/v/`. A new account also needs its id in `scripts/cut-clips.mjs` and a new `CLOUDFLARE_API_TOKEN` secret, and the new bucket
   needs the same CORS rule for both site addresses.
3. If the clips are gone too, empty `src/data/clip-cuts.json`, `clip-loops.json`, `clip-shares.json`, `clip-posters.json`, `mixtapes.json`,
   `night-reels.json` and `trailer.json` to `{}`, and run "Cut new clips" from the Actions tab. A full remake
   takes about 3 to 4 hours and carries on the next night if it runs out of time.
