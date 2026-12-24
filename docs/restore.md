# Putting the league data back

**First, the quick way.** The database keeps the last 100 versions of the league data by itself. Signed in as the editor on
intel.poolean.net, open the account menu, "Past versions", and pick one. Use this for a bad save or a game deleted by mistake.

**From a nightly backup**, when the history is no help or other tables were lost too:

1. On GitHub, Actions, "Back up league data", open the run for the night you want, and download its artifact (kept 30 days). Unzip it.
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

**Not in the backup:** private labels, the secret award ballots (only an open vote matters), the phones signed up for alerts (each turns
alerts on again), and the editor's sign-in. The videos are in the R2 bucket, not here, and have no second copy.
