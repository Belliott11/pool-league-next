# Working on Poolean Intel

Pool basketball league stats site. React 19, Vite, TypeScript, Tailwind v4. Live at https://belliott11.github.io/pool-league-next/
and https://intel.poolean.net (the user's domain, served from the same Pages build), deployed from `main` by `.github/workflows/deploy.yml`. League terms are defined in `CONTEXT.md`; use them.

## Merging into Poolean (agreed 2026-11-29)

Intel is being merged into Adam's Poolean app (`AdamMirmina/poolean`: Expo iPhone and Android app plus web, PocketBase). The contract is
that repo's `docs/COLLAB.md` and the order of work `docs/MERGE-PLAN.md`; read both before any merge work.
- **Poolean's look wins in the merged app**: its blue, gold, black and white palette, Saira Condensed and Hanken Grotesk type and its
  layout rules. Intel's screens are rebuilt natively inside Poolean (no web page inside the app), mostly under its Stats tab. A merge
  that looks like two apps joined together is a rejection. Here on intel.poolean.net the Poolean theme is the default (`data-accent`
  "poolean"), and the other colours stay in the Look menu.
- **Native changes go through the `needs-build` label**: a new native package, permission, icon, SDK or version number cannot ship over
  the air. Label the pull request `needs-build` and leave it open; Adam batches them into one build and one App Review. Never trigger a
  build, store step or anything that costs money, hands out a credential or touches live player data: those are `needs-adam`.
- The channel is GitHub issues and pull requests in that repo (titles start with the topic, "Merge: ..."; the ask in the first
  sentence). Branches `ben/<topic>`; commits there authored by Ben with no co-author trailers; every changed screen shown at 390 px and
  desktop, light and dark, with empty, loading and error states, screenshots attached. `npx tsc --noEmit` and `scripts/tests` pass first.

## Shared stats in Poolean (2026-11-29)

Ben wants Intel's screens carried over to Poolean mostly 1-1 (same rows, features and numbers, in Poolean's look), so Intel's stats code
goes into Poolean's `shared/stats/` first (AdamMirmina/poolean#7). `scripts/shared-stats.mjs <poolean checkout>` copies the 25 files in
`FILES` plus `poolean-seasons.json` and `rulebook.json`, changing only import paths; `--check` exits 1 when Poolean's copy differs.
`SHARED_STATS_DIR=<poolean checkout> npx vitest run src/lib/sharedStats.test.ts` writes the answers Poolean's
`scripts/tests/shared-stats.test.mjs` must match exactly (leaderboard, Points added, win chance added every play, the pre-game read) on
Poolean's made-up league fixture. Change a formula in one of those files here, then copy, regenerate and send both to Poolean together.
Poolean's own copy of the filmed games is missing Intel's later tags (204 contest levels, 243 passers, 339 shot types, matchups for 6
games, 2026-11-29), so ported screens read Intel's public league row (`src/lib/intelLeague.ts` there) until a sync is approved
(AdamMirmina/poolean#11, needs Adam). Settle it was the first screen ported 1-1 (AdamMirmina/poolean#10); the full port list and order
are AdamMirmina/poolean#9. An older head-to-head card on Poolean's per-20 numbers sits on its `ben/head-to-head` branch, superseded.
The classic layer itself (`legacy-core.ts` with site, nbaComps, scouting, newSeason, dayLoad, sampleSize) is in the copied set since
2026-11-29; the copy script also turns its four load-time `localStorage.getItem` reads into `globalThis.localStorage?.getItem` (a phone has
none). Poolean syncs it like `syncLegacy` in its `src/lib/intelLeague.ts`. So any classic panel's math is available there to port.

## The port merged (2026-12-03)

Adam merged the Intel port into Poolean's `main` on 2026-12-03 (AdamMirmina/poolean#28 to #52 and the batch merge on top: Games tab and game page,
film viewer with notes, Play all clips and the score on the game video, Pick'em, points lines, bets, goals, Play of the Year, voice scoring,
headlines and injury report, Filters, search, the Stats page's Shooting, Matchups and History panels, the Player page's Overview, Winning,
Matchups and History panels, Play search, review cards, and the accessibility fixes). `scripts/shared-stats.mjs` now also copies `scoreAt`
and `playByPlay` (the score bug and play-by-play over the game video). The classic Season recap, Season timeline, Party recap, Iron Man and Upset tracker are ported too: the "old site" history they read is
Poolean's own season history (power rankings and parties), installed for the classic layer by Poolean's `src/lib/pooleanHistory.ts` (Ben,
2026-12-08: "the old site history is poolean"). Not ported on purpose: the shot arc and
flake stats (film-tracing and RSVP history are not in the shared copy), the Look menu (Poolean has its own dark mode and accent colour) and the
classic Play Style Clusters (replaced by Stat Strengths). 1.0.3 (build 17) was released on 2026-12-10; 1.0.4 (build 18, the widget and Live Activity) could not be sent for review while 1.0.3 waited, so sending it is Adam's next store step. Keep `scripts/shared-stats.mjs --check` and Poolean's `shared-stats-expected.json`
level when a formula changes.

## Predictions in Poolean (2026-12-14)

Asked "port the predictions from intel". The scoring (`src/lib/predictions.ts`, plus `oldSite.ts` it reads) is in the shared copy, and the
database half moved to `src/lib/predictionsCloud.ts` so the copy has none. Poolean reads and saves the same `season_predictions` rows
(its `src/lib/predictionStore.ts`, through `save_season_prediction` with its own phone key), so entries made on either side count once.
Picks made on intel.poolean.net can still be changed only from that phone. The shared-stats answers include `tabs.predictions`.

## Stat entry stays on Intel (2026-11-30)

Ben, 2026-11-30: "could we have stat entry stay on intel". Stat entry (and the other editor screens that write game data: clip review and follow, headline tones, new season, backups) is not carried into Poolean. It keeps running here on intel.poolean.net, which stays up for editors. Poolean's Settings has an Admin row "Stat entry" that opens this site. This replaces the "admin tools wait for the staging PocketBase" step of AdamMirmina/poolean#9 for stat entry; the other write features (Pick'em, points lines, bets, awards voting, RSVP, goals, Play of the Year, season teams, film notes) are still ported once the staging database exists.

## UI check (2026-11-29)

`npm run ui-check` (`scripts/ui-check.mjs`, after `npm run build`) opens every main page and each of its tabs (Games home, Stats, Rules, Hall of
Fame, Awards, Season teams, Dream matchup, head to head, How it works, Season preview, the most-played player, the newest filmed game and its
night recap) at 375, 393, 412, 820 and 1280 px, light and dark, with reduced motion so colours are read after fades. It fails on sideways
scrolling, axe failures (WCAG 2.1 AA plus 2.2's tap-target size, serious or critical) and script errors, saves a full-page picture of each
view and `ui-check/report.md` (ignored by git). `--quick` is one phone size. `.github/workflows/ui-check.yml` runs it on every push to `main`
and every pull request; the pictures are the run's artifact. 88 views were clean on 2026-11-29. Add a new page to `views()` when it ships.
The Poolean theme (`data-accent="poolean"` in index.css: Adam's blue #0B63D6 and gold, Saira Condensed headings) is the default in
`public/theme-boot.js`; better and worse are blue and orange there, not green and red (asked 2026-11-30: #0b63d6 and #b4540a light, #6aa6ff and #ff9a52 dark; errors keep the red), Team A is pool blue and Team B gold as in the Poolean app (the accent's complement would have been orange, the worse colour), and badge tints are 10%. Poolean's theme.ts up/down and its zone heat map use the same pair.

## Rules

- No 1-99 ratings anywhere (Ben, 2026-12-16: "don't have any 1-99 ratings"): `ratings.ts` keeps only `MIN_GAMES` in use, and
  `src/lib/noRatings.test.ts` fails if a page or component reads its overall or skill ratings.
- No em dashes in any site text. Avoid "worst" style labels (one exception, asked 2026-11-27: the voted award is called "Worst Duo"). Use they/them for anyone whose pronouns are not stated (the regulars are
  he, Kayla is she).
- Nobody dribbles in this league (Ben, 2027-01-01): never say dribble in site text, advice or chat. `src/lib/noDribble.test.ts` fails if it comes back.
- Push finished work to `main` without asking (Ben, 2026-12-16: "always push"). Before pushing: `npx tsc -p tsconfig.app.json --noEmit`, `npx vitest run`, `npm run build`. After pushing to `main`, check the deploy
  run passed before saying anything is live. If it fails with "No artifacts named github-pages were found", rerun it.
- Poolean too (Ben, 2026-12-30: "always merge and publish"): once every check passes, merge Ben's own pull request there and publish it over the air
  without asking, then check phones' update and poolean.net. Still Adam's: anything labelled `needs-build` or `needs-adam`, and changes the server
  has to be updated for. If main has moved, or a review or comment asks for something, deal with that first.
- League data is one `league_state` row in Supabase project `cthhlwvhmpvthpkivwps`; `league_state_history` holds snapshots. Read it over
  REST with the anon key in `public/cloud-config.json` (never print the key). Before changing or deleting league data: ask first, insert
  a snapshot into `league_state_history`, then verify counts after.
- `src/lib/stats.ts` and `src/lib/legacy-core.ts` compute the same stats and must stay equal.
- Headline style is B+C: specific, deadpan, everyday. "Rerun the reads" and "rerun the headlines" are on-request recipes. Hand-written
  lines live in `src/data/custom-headlines.json` and `src/data/advanced-reads.json`.
- "Now what" from the user means: pitch new ideas (features or analysis not built yet), not a maintenance or pre-season checklist.
- To test an editor screen without signing in, make a temporary `_x.html` plus `src/_x.tsx` that renders the component with live state in
  `src/_state.json`. Delete all three before committing, and never commit the state file. `public/test-data.json` (a copy of live state)
  is also never committed; the tests that need it skip without it.

## Filter defaults

Outlier games count by default until the league has 20 filmed games (`OUTLIERS_OFF_AT` in `src/lib/filters.ts`), then are left out by
default. App calls `setFilmedGames` before working out the filters. The phone saves `outliers` only when it differs from the default
(`storeToggles` in `src/lib/toggles.ts`), so the default can move for everyone who has not chosen. "Default" everywhere (written reads,
the Filters badge, the reset) means `defaultFilters()`.

Leaving outliers out only changes averages, rates and models (everything reading `qualifyingGamesForPlayer`). Records, best games,
personal bests, streaks, night recaps and highlights read every game's own line (`playerLine`, `recordBook`, `bestGames`) and never
change with it. Which games are outliers is worked out fresh from the player's current games on every call (no cache), so each new stat
entry can move a game in or out. `src/lib/outliers.test.ts` checks all three, in both stat engines.

The newer models follow the same filters (since 2026-11-28; before, several counted every game): Points added (`pointsAdded`), win chance
added every play (`winChancePlays`), the form rating (`gameLines`/`currentForm`) and so Who's improving and the balancer's form, Who makes
you better (`teammateFit`) and Do players tire? (`fatigue`) count even-team games only unless imbalanced games are included, and leave each
player's own outlier games out of that player's numbers (`outlierGames` and `countsForPlayer` in stats.ts); the league's rates still use
every game, and one game's own line (`pointsAdded(state, { only })`) never changes. The filters can change without a new copy of the league
data, so caches of these keep the filters they were worked out under (`JSON.stringify(filters())`). Exceptions on purpose, which use every
game whatever the filters: the night grade and night grades (`currentForm(state, undefined, true)`, a night's own line like the recap), the
season preview's form, and model checks (`formVsRead`, form.test.ts). The past-seasons switch: the form rating, Who's improving, Who makes
you better and the Player page's Early or late? get the season view like the other player cards; league-wide checks (rule changes,
weather, calibration, Is a 3 worth it?, Do players tire? for the league) keep every game. `src/lib/filterFollow.test.ts` checks it with
live data.

## Written text and Filters

The written reads and headlines are for the default Filters. With any other filter, `writtenReadFor` and `customStories`/`customNight`
return null, so the Player page, Advanced reads, Wrapped and the headline lists show the versions worked out live, which follow the
filters. Lines are only saved for visitors (`publishedStories`) at the default filters.

## Rerun the reads and headlines (recipe)

1. Save live state to `public/test-data.json` (never committed). A temporary `src/_rerun.test.ts` stubs `localStorage`, imports with
   `await import`, calls `setPaceGames(state.games)` (as App does; without it every per-game number is slightly off) and
   `syncLegacy(state, DEFAULT_TOGGLES)`, then writes `advancedReads`, `seasonStories`, `previewStories`, `awardRace`, `ratings` and the
   leaderboard rows to a file (console output is swallowed).
2. Check every number in `advanced-reads.json` and `custom-headlines.json` against that. Old-site pair records come from
   `src/data/poolean-seasons.json`. To tell rule changes from data changes, compare the games' event lists with a `league_state_history`
   snapshot from the `writtenAt` date.
3. Rewrite what drifted (B+C style), set `writtenAt`, bump `filmedGames` if games were added, and run `npx vitest run` with the test file
   present (the written-read checks run then). Delete the temporary test and the state file before committing.

## Clips

- `src/lib/clips.ts` finds clip candidates from the shot log and applies the editor's reviews (`game.clipReviews`, type `ClipReview`):
  keep or skip, note (never shown; it decides where a clip goes: `noteTerms` and `likeness` match it to headlines, five times the label's weight, reading variants and synonyms as one, and `notePlayers` puts each player it names on the clip (a first name two players share, like the two Michaels, means the one who was in that game), rough for anyone on the wrong end, "dunks on Lukas", "zach airs a 3", unless their look is marked good), crop, trim, who, looks (good or bad per player), follow path, hand-picked
  stills (keys prefixed `still|`). A "bad" look makes a clip rough for that player: only shown with bad news about them.
- Captions (asked 2026-12-09: notes stay private, only a tidied version is shown): `src/data/clip-captions.json`, keyed `<gameId>|<review key>`, each a
  hand-written line from the note (deadpan, specific, never harsher than the note) with `of`, the note's FNV hash. `captionFor` shows it only
  while the note reads the same, so an edited or new note shows the plain label until "rewrite the captions" (on request: write a line for
  every kept review whose note has no matching caption). Shown on tiles, the clip dialog, headline pictures, share titles, vertical videos and
  reel captions (`fitCaption` in cut-clips wraps long ones).
- Kinds of play (asked 2026-12-09: most players' clips were all their own shots): besides makes, blocks and steals, `rawClips` offers the
  passer's assist (`assist`, the scorer in `who`), each defender's stop on a medium or heavily contested miss (`stop`), offensive rebounds
  (`board`, 1.5 s after the miss) and every steal (with "then X scores" when a basket follows within 10 s). `bestClips` never shows one
  moment twice in a strip (3 s apart in the same game) and, for one player's strip, costs a repeated kind 5 instead of 2. On 2026-12-09 Adam
  had 16 assists and 22 stops on film and no clip of either.
- Rule tags (asked 2026-12-12, for rulebook sections no note describes): "Shows a rule" in clip review saves `ClipReview.rule`, a section title of the
  current rulebook, carried onto the clip as `rule`. Poolean's Rules tab shows a tagged play under that section ahead of plays matched by their note.
- Editor screens: `src/pages/games/ReviewClips.tsx`, `PlayerClipsPanel` on the Players page, `src/components/CutPreview.tsx`.
- Following (`src/lib/track.ts`): players are followed automatically from one tap; the ball by hand, a tap every half second. Automatic
  ball finding failed on this footage, so do not retry it. "Follow whoever has the ball" chains players: the editor taps the carrier at
  the start and at each change of hands that `src/lib/ballCarrier.ts` lists from the shot log (pass and rebound times are estimated
  around the logged shot). Players cannot be told apart automatically: caps vary and are not recorded.
- The followed version is the one shown everywhere: a clip with a follow path is cut with the follow camera baked in (below), and until
  its cut exists `ClipBackdrop` follows it in the browser at every size. Since 2026-12-10 an editor's crop with no follow path is cut in the same way, held still
  (`cameraOf` in clipCuts.ts; asked: "make sure all my proper zooms occur, especially on vertical videos"), so it shows zoomed at every size
  once cut; before its cut the static crop applies only to backdrops narrower than 640px (`SMALL`). Tiles show the play's 1200px picture before the 400px frame saved in the browser (that one blurred
  when zoomed). A still (picked by hand, or made from a clip's frame with "Start a still from this frame") shows as a picture: no play button, never
  played as video, no vertical video, and never a follow path, even when made from a followed clip (`reviewed` in clips.ts drops it).
- Video frames can only be read (stills, following) on the live origin: the R2 bucket's CORS allows only belliott11.github.io and
  intel.poolean.net. Headless
  browsers run IntersectionObserver fine; the user's hidden preview pane does not.

### Short clip files

Every clip plays from its own ~1.2 MB file instead of seeking into a 150 to 280 MB recording. `npm run cut-clips`
(`scripts/cut-clips.mjs`) cuts each clip's stretch (`cutWindow` in `src/lib/clipCuts.ts`: 5 s before to 6 s after, or the editor's trim)
with ffmpeg, uploads it to the `pooleanintel` bucket under `clips/`, and lists it in `src/data/clip-cuts.json`. A followed clip's cut has the
follow camera in it (crop to 1/zoom along the smoothed path, `cutPath` and `clipCutKey` in clipCuts.ts; its key ends `|f<tag>` of the path
and zoom, so changing the follow cuts it again, and `clipSource(...).followed` tells players not to crop it again); its share picture is
cropped the same way. Share ids stay on the plain key. Clips not in the list
play from the full recording, so a new or re-trimmed clip works before it is cut. `.github/workflows/cut-clips.yml` runs it nightly
and commits the list; it needs the `CLOUDFLARE_API_TOKEN` repository secret (an R2 token with Admin Read & Write, since bucket-scoped
tokens only work with the S3 API). In a cloud session the same token is saved on the "pool-league-next" environment for
api.cloudflare.com.
Light loop copies (2026-12-13): each cut also gets a 480-line copy with no sound (`makeLoop`, `-loop<LOOP_STYLE>.mp4` beside the cut,
listed by the cut's key in `src/data/clip-loops.json`, also in clip-data.json), about a third of the cut's size (an 11 s cut 1.2 MB to
0.4 MB) and hard to tell apart at a tile's size. `clipSource(...).loop` gives it; `ClipBackdrop` plays it when the backdrop is narrower
than `LOOP_MAX` (640 px), so a phone's tiles and header download a third as much, and a tap still plays the cut with controls.
New cuts get theirs as they are cut; `npm run cut-clips -- --loops` makes only the missing ones, from the uploaded cuts.
Higher quality (2026-12-16, asked: "make everything higher res"): the recordings are only 1280x720 at about 1 Mbps (checked with ffprobe on
all five), so nothing can be sharper than that; what changed is our own squeezing. Cuts keep the recording's size at CRF 19 (capped at
4 Mbps, about 2 MB for 10 s, was CRF 28 capped at 900 kbps), loops stay light, 480 lines at CRF 30 capped at 500 kbps (`LOOP_STYLE` 4; 720 lines for a few hours made phones load three times as much, asked 2026-12-16: "will this make everything load slower"), pictures are the
recording's height at JPEG quality 2 (was 1200 wide at 4), followed cuts and pictures scale back to the recording's height (capped at
1080, `lines`), vertical videos are 1080x1920 (`VERTICAL_STYLE` 6, every size times `K` 1.5), and reels encode at CRF 19 up to 6 Mbps.
`CUT_STYLE` (2) is in each cut's file name (`-c2.mp4`) and `PICTURE_STYLE` (2) is `pstyle` on its clip-shares or clip-posters entry, so a
cut or picture made under an older style is made again. A sharper recording (uploaded at 1080 or 4K, not shrunk by the phone's picker)
would raise all of it with no code change.
60 fps (2026-12-16, asked: "the videos need a fps boost"): the recordings are 30 fps, so cuts, loops, vertical videos and every reel's
plays are made at 60 by motion interpolation (`SMOOTH`, ffmpeg's minterpolate, after the follow crop and before scaling), about 15 s of
work per second of video on one core. Each recording's missing cuts and vertical videos are made side by side first (`runParallel`, one
ffmpeg per core; a failed job leaves no file), and reels make their plays' stretches the same way into `work/reel-src` (named by a hash of
the stretch). Styles moved to `CUT_STYLE` 3, `LOOP_STYLE` 4, `VERTICAL_STYLE` 7, `TRAILER_STYLE` 9, `MIXTAPE_STYLE` 7, `NIGHT_STYLE` 7, so
everything is remade once. A full remake takes about 3 to 4 hours in Actions: the job may run 355 minutes, and the commit step runs even when
the cut step times out, so whatever was cut is listed and the next night carries on.

Cuts for the film viewer (2026-12-24, asked in AdamMirmina/poolean#276: "cut every filmed play and warm new cuts"): every filmed shot and
live-ball turnover with a video time that no cut holds gets its own cut, loop and picture (`filmCuts` in `src/lib/filmCut.ts`; `film: true` in the cut plan), 102 shots
on the first run, turnovers since the same night (asked). They are never offered as clips, reels or share links; their pictures are in clip-posters.json. Intel's film viewer
opens a play from its own cut or one that holds it (`filmSource`: 2 s before to 1 s after; a zoomed cut only for its own play), as Poolean's
`src/lib/filmSource.ts` does. `served` asks for each
upload once through `https://poolean.net/v/`, so Cloudflare has a copy before the first viewer.

### Share links and pictures

`npm run cut-clips` also saves a picture of each play (`clips/.../<name>.jpg`) and lists shareable clips in
`src/data/clip-shares.json` (bad looks and rough plays too since 2026-12-11, asked: "many times they are funny"). Every other clip and still gets a picture too, listed apart in `src/data/clip-posters.json` (asked 2026-12-10: "take a picture of every clip and still, also bad ones should still show"), which `posterOf` reads after clip-shares and nothing offers for sharing; `npm run cut-clips -- --pictures` makes only the missing pictures (no cuts or reels, so it is safe where Piper is missing). The build writes `clip/<id>.html` for each (the `clipPages` plugin
in `vite.config.ts`): the preview title and picture, then a redirect to `#/games/clip/<id>` (`src/pages/games/ClipPage.tsx`). Ids come
from `clipId` in `src/lib/clipShare.ts`. Clip tiles have a Share button. A shareable clip that knows where the play is (a follow path or the
editor's crop) also gets a vertical video for Instagram stories and reels (`makeVertical` in cut-clips: the editor's zoom of the height, `vShare`, between 40% and 80%, 9:16, following
the play across and down, 720x1280, "POOLEAN" at the top, what, who, the date and poolean.net at the bottom (Intel branding dropped from every video 2026-12-15, asked: "make the videos just say poolean"); `vertical` and
`vstyle` in clip-shares.json, `VERTICAL_STYLE` to remake them); the tile's phone button hands it to the share sheet as a file, else
downloads it (`VerticalClip` in ClipTile.tsx). The recordings have no sound, so neither do the clips. Every link that is sent (share buttons, link previews) uses the public
address in `src/lib/site.ts` (`https://intel.poolean.net/`; the clip pages' copy is `SITE` in `vite.config.ts`).

### Season trailer

The same script joins the season's 8 best plays (two per game at most, rough ones included since 2026-12-11, followed where set) into
`clips/trailer/season-<hash>.mp4` (`makeTrailer`): a title card ("POOLEAN, Top plays, summer <year>"), then each play at normal
speed from 3.5 s before its logged moment to the end of its cut (no slow motion: the logged moment is often the release or a late tap,
so the old slowed stretch around it cut plays off before the basket; removed 2026-11-26), a caption bar (what and who, the date, "Play n of 8"), a
different xfade transition into each, light colour grading, and an end card with poolean.net. Music since 2026-12-24 (below). Fonts from `scripts/og-fonts`.
Reels (the trailer and mixtapes) cut each play's own stretch straight from the recording (`reelWindow` in clipCuts.ts: at least 3 s
before the moment and 5 s after, or 1.5 s past the editor's end), with the follow camera over it, because clips' trims are often tight
and cut plays off before the basket (2026-11-26). Rebuilt when the plays change or `TRAILER_STYLE` is bumped; `--trailer-preview` builds it into the work folder from the uploaded cuts
without uploading. Listed in `src/data/trailer.json`. The Top plays card on the home page
(`src/pages/games/TopPlays.tsx`) has the button.

### Player mixtapes

The same script makes each player's mixtape: their own best plays of the season (up to 6, two from a game at most, only moments that go well for them since 2026-12-15 (`mixtapePlays` in `src/lib/mixtape.ts`, `MIXTAPE_STYLE` 4; rough ones were in from 2026-12-11), no stills,
followed where set) with the trailer's look and their name on the title card ("<NAME>, Mixtape, summer <year>"), for anyone with at
least 3 (`CLIP_MIXTAPES` in the cut plan, `MIXTAPE_STYLE`). Uploaded as `clips/mixtapes/<pid>-<hash>.mp4` and listed in
`src/data/mixtapes.json`, which the nightly workflow commits. The Player page's At a glance card has "Watch <name>'s mixtape"
(`MixtapeButton` in `src/components/ReelButton.tsx`). Nine players had one on 2026-11-26.

### The night in 60 seconds (2026-11-27)

The same script makes each filmed night's reel: its best plays (up to 6, two from a game at most, rough ones included since 2026-12-11, no stills, followed where
set, games in the order they were played by `nightOrder`), for any night with at least 3 (`CLIP_NIGHTS` in the cut plan, `NIGHT_STYLE`),
with the trailer's look and "<Month day> in 60 seconds" on the title card, plus a vertical copy (`style.vertical` in `makeTrailer`: 720x1280,
each play cut at 80% of the recording's height around the follow path or the editor's crop, captions above the bottom 250 px Instagram
covers). Uploaded as `clips/nights/<date>-<hash>.mp4` and `-v.mp4`, listed in `src/data/night-reels.json`, which the nightly workflow
commits. The night recap shows "The night in 60 seconds" and "Story video" (`NightReelButton` in `src/components/ReelButton.tsx`).
`npm run cut-clips -- --night-preview [date]` builds both into the work folder without uploading.
Commentary (2026-12-07, `NIGHT_STYLE` 2): each play is called from its play-by-play line with the score after it (`playCall` in
`src/lib/reelCalls.ts`, "That's the game" on the last make), plus an opening and closing line, spoken offline by Piper (`piper-tts` 1.8.0,
voice en_US-ryan-high, installed and cached by cut-clips.yml; `PIPER` and `PIPER_VOICE`). Each line starts 0.8 s before the play's moment,
sped up to 1.3x at most to fit. Without Piper the reels are made silent as before; `voice` in night-reels.json tells `NightReelButton` to
start with sound.

### Music in the shared videos (2026-12-24)

Asked by Adam (he picked royalty-free tracks). `scripts/reel-music.mjs` puts a CC0 track (`scripts/music`, each with its license) under the
season trailer and the mixtapes (Funked Up) and both copies of each night reel (Funky House), the last step of `cut-clips`. The picture is
copied, not made again, so it takes seconds a reel. Alone it is at -16 LUFS; under commentary -21 and lower while a line is spoken. The file
name ends `-m<MUSIC_STYLE>.mp4` and the entry says `music`; the file without music stays in the bucket, and a new mix starts from it. The
site still starts the trailer and mixtapes muted, with a line saying there is music. Single plays' vertical videos have none. Poolean plays
its own copies of the tracks under Wrapped, the night story and Watch all (`MontageMusic` there).

## Clip lists for the Poolean app (2026-12-11)

Each build also writes `clip-data.json` at the site root (the `clipData` plugin in `vite.config.ts`, `CLIP_DATA`): clip-cuts, clip-shares,
clip-posters, mixtapes, night-reels, trailer and clip-captions in one file with `v: 1`. Poolean reads it when the app opens
(`src/lib/clipData.ts` there) and writes each list into its bundled shared/stats copy in place, so the nightly clip run reaches phones with
no Poolean pull request (asked 2026-12-11). Renaming a list or changing a list's shape needs `v` bumped and Poolean's `VERSION` with it;
an older file is ignored there. cut-clips.yml starts the deploy after it commits, so the file follows each run.

## Clips through the edge cache (2026-12-09)

Everything played from the bucket goes through `https://poolean.net/v/<key>`, a route on Adam's Worker (`web/src/videos.ts` in
AdamMirmina/poolean#100) that keeps each file in Cloudflare's edge cache (a year for `clips/`, a day for the rest), answers byte ranges and
sends CORS for both site addresses. `VIDEO_CACHED`, `VIDEO_BUCKET` and `viaCache` in `src/lib/clipCuts.ts`; `clipSource` and `VIDEO_HOST`
use it. Saved addresses and cut keys keep the bucket's r2.dev address, and cut-clips still uploads to the bucket. Poolean also keeps each
short clip on the phone after its first play (`videoSource` in its `src/lib/video.ts`).

## Score on the game video

`src/components/ScoreOverlay.tsx` (around `GameVideo` in `GameVideoPanel.tsx`), `src/lib/scoreAt.ts`: a score bug in the corner of the
game video that follows the video's time: the score after each basket (counted `LAG` 1.5 s after the shot's video time, since that is the
release), a bar for Team A's live win chance (from `oddsTimeline`), and who scored for a moment after each basket. Only for games whose
shots have video times, and only inside the game's own stretch of a shared recording. "Score on the video" under the video hides it
(localStorage `pooleanScoreOverlay`). It sits over the page's player, so a phone's own full-screen player does not show it.

## Headlines and clips

`src/lib/headlineClips.ts` gives a headline a clip only when it knows who the headline is about and whether it is good or bad news for
them: the editor's mark (`state.headlineTones`, set from the clapperboard beside each headline, `src/components/HeadlineTone.tsx`),
else `src/data/headline-tones.json`. Clips are never reused across headlines shown together. The dialog offers a guess for unmarked headlines
(`src/lib/toneGuess.ts`, a word count over the marked ones, shown only when at least 80% sure); it is never applied by itself.

## Voice stat entry (2026-12-30)

Asked "do all" of what to plan next (a weekly "Who am I?" was turned down: do not re-pitch it). "Say the play" (`src/pages/statentry/SayThePlay.tsx`,
above the add buttons in stat entry): tap the court where the shot went up (takes the video time, pauses the film, listens), then say the
rest: "Zach good off Ben, Ian heavy, catch and shoot", "Adam drive, miss, Evan beat, Lukas rebound"; a button for turnovers, steals and fouls
("Alex bad pass, Zach steal"). `src/lib/voicePlay.ts` (`parsePlay`, `asksFor`, `playLine`, `savePlay`) turns the words into the same event the form saves:
2 or 3 comes from the spot, the defender from the matchups list when unsaid, and what is missing is asked for (answer out loud or tap). A complete
play saves after 2.5 s; "Fix it" changes only what is said. The box takes the sentence typed, or from the phone keyboard's microphone
where the browser cannot listen. `voicePlay.test.ts` says every logged play (365 shots in three word orders, 113 turnovers on 2026-12-30) and must
rebuild it exactly. It cannot test a real microphone: names the phone mishears go in `SOUNDS`, phrases in `PHRASES`. Before it a game took 108
to 522 taps, about 7 a play. `src/lib/speech.ts` is the browser's recognition, shared with voice scoring.
Buttons (2026-12-30, asked "can you have more buttons and interactable features"): the whole play can be tapped instead of said (`startPlay`: tap the
player, then the same questions, plus the pass, who took it and on whom, `unasked`), every part of the play on screen is a button (`partsOf`; a
part changed by a tap waits for Save), film buttons sit above the court (a direct video only), "Listen when I tap" turns the microphone off
(localStorage `pooleanSayListens`), and "Change one of the last plays" opens the last 5 again (`playOf`) and saves over them in place with the same
ids (`replacePlay`), so clips, reviews and notes keep pointing at them. The test opens and saves every logged play and must change nothing.

## Original recordings (2026-12-30)

- "Film a night" (`#/games/filming`, `src/pages/games/FilmingGuide.tsx`, in search and linked from the game's video panel): iPhone settings, where to put it, how
  to send the original, and "Check your camera", which looks at a test video on the phone and never uploads it (`cameraReport`, `recordingIsHdr`).
- Uploads carry on (`src/lib/uploadResume.ts`): a big upload that stops keeps its sent parts (Cloudflare holds them 7 days) and picking the
  same video for the same game again sends only the rest; it waits through lost signal and keeps the screen on. The limit is 8 GB.
- Lighter copies (`scripts/viewing-copies.mjs`, nightly before cut-clips, listed in `src/data/viewing-copies.json`): an original that is HEVC, HDR or over
  5 Mbps gets an H.264 copy at up to 1080 lines and 4 Mbps under `views/`, with the same times. `viewingUrl` in clipCuts.ts plays it wherever a whole
  recording plays; clips are still cut from the original (from the copy when it is HDR). A recording already filmed at 60 skips the made-up frames
  (`smooth`). Files over 300 MB go up through the bucket's S3 address with keys made from the same token; "Cut new clips" run by hand with
  "check_uploads" proves that path. An hour a night at 1080p 60 is about 5.5 GB plus a 1.8 GB copy; R2 is free to 10 GB, then $0.015 a GB
  a month ($0.0185 from March 2027).

## Recordings

Live games save `startedAt`, `endedAt` and an `at` time on every basket (the editor's in the site, friends' in the `live-score`
function, version 4, which takes the phone's tap time when it is within the last six hours). Uploading a recording reads when it started
(`src/lib/recordingTime.ts`: the MP4/MOV "mvhd" header, kept in original phone files; else the file's date less its length), saves it as
`recordedAt` on the shared recording or game, and places each live-scored game in it by the clock (`placeGames`; a start typed by hand
is never moved). "Use the live baskets" in stat entry then gives each shot its video time (1.5 s before the tap). Finding game breaks
from motion in the video was tried: right on one recording, wrong on one of two breaks on another, so it is not used.

Shrunk copies (2026-12-25, asked): a phone's photo picker sends a shrunk copy (all five summer 2026 recordings came as 1280x720 at about
1 Mbps). `recordingQuality` in recordingTime.ts judges a picked file before the upload by bits a second for each pixel, and `GameVideoPanel`
asks: pick the original (Photos, Share, Save to Files, then Choose Files) or upload this copy anyway. An original filmed under 1080 lines
uploads with a note. A 1080p iPhone original is about 60 MB a minute, so a 45-minute one is about 2.7 GB (the upload limit is 8 GB); the private copy in `Belliott11/pool-league-videos` splits files GitHub would refuse (2 GB each).

## Keeping score on a bad signal (2026-12-23)

`src/lib/scoreQueue.ts` holds everything a friend taps while keeping score (baskets, undo) and sends it one at a time in
order, kept on the phone (localStorage `pooleanScoreQueue`) through no signal, leaving the page or closing the site. The `live-score` function
(version 9; its rules are in `supabase/functions/live-score/apply.ts`, which the site's tests run as they are) counts each id once, and an undo
names what it takes back (`target_id`), so one sent twice takes back one basket; an undo with no id (Poolean's) still takes the newest. A busy
server answers 503 and the phone sends again. Baskets the game ended without show in `RefusedBaskets` for the editor to add. When a friend
finishes a game while the editor has something unsaved, `adoptScorekeeperScores` keeps it finished (before, the editor's save started it again
without the friends' baskets). New live games are dated by New York time (`today` in fantasy.ts). `src/lib/scoreQueue.test.ts` rehearses it.

## Reviews (instant replay, after the game)

"Review that" on the live screens (`src/components/ReviewThat.tsx`: the editor's scoring screen saves it directly; friends' watch screen
sends it to the `live-score` function, version 8, action `review`) saves the moment it was tapped, an optional note and who flagged it,
in `game.reviews` (type `Review`). Once the recording's start time is known, `reviewTime` in `src/lib/reviews.ts` places each one in the
video, and the Reviews card under the game video (`src/pages/games/ReviewsCard.tsx`) replays it from 8 s before to 3 s after, looping,
at normal, 0.5x or 0.25x speed; the editor records "Call stands" or "Overturned". Without a recording time, the editor can set the moment
from where the video is.
Who calls for a review (asked 2026-11-28): `reviewTally` in reviews.ts counts each person's flags, overturned, stood and waiting (not
watched back yet), their calls newest first, and unsigned flags; `rightShare` is overturned out of the ones called, in italics under
`MIN_SETTLED` (3). Card `ReviewRecord` (`src/components/ReviewRecord.tsx`) on the Rules page under Trial rules (tap a name for their calls,
each linking to its game, where the Reviews card is), `PlayerReviews` on the Player page's History tab (hidden until they flag one), and the
Hall of Fame's Replay review board. On 2026-11-28 no review had been flagged yet, so the card shows how it works.

Live stream with instant replay: anyone at the game pastes the unlisted YouTube live link (`src/components/StreamLink.tsx`; the editor's
screen saves it directly, friends' through the function's `stream` action, which accepts only https YouTube links), saved as
`game.streamUrl`. Both live screens show it (`src/components/LiveStream.tsx`) with Replay 10s, 30s and Live buttons. A "Review that"
from a phone watching the stream saves where the stream was (`videoTime`), exact without any clock. When the game finishes, the stream
becomes the game's video (`finishLive`, and the function's finish) unless it already has one. YouTube is blocked in this cloud
environment, so the player itself can only be tested on the live site.

## Player page

Summary first (`src/pages/PlayerDetail.tsx`): the header, an "At a glance" card (`src/pages/PlayerGlance.tsx`: standing, win rate,
assists, true shooting, best at and work on from the scouting report), then tabs (Overview, Shooting, Defense, Passing, Matchups,
History) holding every panel. "Jump to a panel" switches tabs through the `panel-section` event in `src/lib/jump.ts`. The Defense tab
opens with "Who stops whom" (`src/pages/PlayerDefense.tsx`, `src/lib/playerDefense.ts`): points allowed per shot guarded against what
the same shooters score on everyone else (leaning on the league's points per shot by 10 shots), ranked at 10+ shots guarded, with the
pairs both ways (shooters they guard, defenders who guard them, 4+ shots each). Who guarded a shot comes from `defendersOf` in
`src/lib/matchupRecord.ts`: the tagged defenders, else the game's matchups list, but only on a contested shot (no contest logged or
"No contest" usually means the listed defender was not there, so nobody is charged; changed 2026-11-25). The Leaderboard's Matchup
Record and Points added (`epa.ts`) use the same rule.

## Leaderboard

Shown to visitors as "Stats" since 2026-11-28 (bottom bar, wide-screen tabs, search, notes that point at it); the code, the
`leaderboard` tab value and every address keep the old name, so links still work. Call it the Stats page in site text.

The same pattern (`src/pages/Leaderboard.tsx`): a "League at a glance" card (`src/pages/leaderboard/LeagueGlance.tsx`: top three by
Two-Way/G and the points, assists, rebounds and true shooting leaders, 3+ games), then tabs (Overview, Shooting, Defense, Matchups,
Trends, History, and Models for editors). Both pages use `PageTabs`, `TabGroup` and `useJumpTab` from `src/components/PageTabs.tsx`;
the tab row pins under the site header by measuring it.

## A player's path through the site (2026-11-27)

First visit: a full-screen welcome over every page (`Welcome` in `src/components/WhoAmI.tsx`, a modal dialog that locks scrolling): pick
who you are (or "Just looking", or Escape), what the You tab is, what the Games tab holds. Any choice is saved on the phone, so it shows
only once. Shared play and Wrapped links skip it (the visitor came for that); a shared film link gets the small "Who are you?" bar. Once a player is
picked, the Player tab reads "You" (bottom bar and the wide-screen tabs), the Player page has "Back to you" when looking at someone
else, and the Games home's card (`src/pages/games/MyCard.tsx`) adds "Next up for you" (`src/lib/nextSteps.ts`, at most 4, most pressing
first: a live game, open Pick'em, opening-night RSVP, their season team, Wrapped in the off-season, their film, their mixtape, the rival's
head to head). A step opens a Games screen, a tab of their own Player page (`openPageTab` in `src/lib/jump.ts`, picked up by
`useJumpTab`'s page id even when the page is not built yet) or scrolls to a card (`pickem-card`, `offseason-hub`). The old row of
buttons is now an "Explore" grid with a line on each (`Explore` in `src/pages/Games.tsx`); "Start a live game" stays a button above it.

## Search, throwback, app card

- Search (`src/components/SiteSearch.tsx`): players, games and pages, from the bottom bar's Search on a phone, the tab row on a wider
  screen, or Ctrl/Cmd+K. It navigates with App's own `go` and `openPlayer`.
- Throwback of the day (`src/pages/games/Throwback.tsx`) on the off-season home: one play a day from the clips in `clip-shares.json`
  (never rough), the same for everyone that day, stepping through every one before repeating; "Another" steps on for that visit.
- Search also answers "Ben vs Zach": their record against each other and as teammates over every result (`pairRecord` in
  `src/lib/headToHead.ts`, from the old site's full results list), and opens the head-to-head page `#/games/h2h/<a>,<b>`
  (`src/pages/games/HeadToHeadPage.tsx`). That page is "Settle it" (a Games home button, and in search): two pickers that change the
  address (so a debate is a shareable link; `#/games/h2h` alone starts on the pair who met most), the all-time record, a tale of the
  tape (`src/lib/debate.ts`: ten stats the site already works out, each with a minimum sample, the better number in bold and the
  verdict as rows won), their best filmed games against each other, a "Share this debate" text, then the filmed head-to-head card.
- The Filters menu has "Back to the default filters" when any filter is changed.
- Older panels' look (2026-11-26): `DataTable`'s phone cards put the place, the name and the sorted column's number (display font,
  not the dot-matrix `font-led`) on one line, with the other stats in two columns; long panel notes show three lines with More/Less
  (`src/components/Hint.tsx`, in `Panel` and `PanelGroup`); the classic markup's numbers use the site font with tabular figures
  (`--font-mono` points at the sans in `legacy-shadcn.css`) and grid cells are rounded tiles; the classic text and panel notes no longer
  use " -- " as a dash (colons, or commas around a pair).
- Accessibility: every Leaderboard and Player tab, the Games home and search pass axe (WCAG 2.1 AA) in both themes. Rechecked 2026-11-28 with the newer
  pages (Rules with the editor's forms, Dream matchup, Season preview, the night recap's grades and reel, Stats Overview and Trends, the
  Player page's Matchups and Overview): one failure, the faded reel length, fixed. Phone widths the same day: newer tables keep to the
  screen by hiding secondary columns below `sm` and folding their numbers into a small line under the name (Teammates, Night grades, Form
  rating, Do players tire?, the rule and trial comparison); the breakdown tables (Points added, Win chance added) scroll with the player
  column pinned (`sticky left-0 z-10 bg-card`, as DataTable does). Mark thin samples
  with italics or a dashed border, never by fading (fading fails contrast).
- Home screen tip (`src/components/HomeScreenTip.tsx`): on an iPhone or iPad in the browser (never from the home screen or on a computer),
  from the second visit, after "Who are you?" and the colors tip are done, so only one tip shows at a time. "Got it" hides it for good,
  "Not now" for a month. On the home screen iOS keeps the saved stats that Safari clears after a week unused.
- Link preview picture (`scripts/og-image.mjs`, the `ogImage` plugin in `vite.config.ts`): each build draws a 1200x630 picture from the
  live league data (before opening night the countdown and last season's best records; in season the standings) as `og/<date>.png` and
  points og:image at it, falling back to the icon if the data cannot be fetched. Fonts are fixed-weight copies of the site's own in
  `scripts/og-fonts` (the renderer cannot pick weights in variable fonts). deploy.yml also runs daily at 20:05 UTC, just after the countdown
  drops a day, counted exactly as the site's (`countdownTo`). In a cloud session Node's fetch needs `NODE_USE_ENV_PROXY=1` and
  `NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt` to reach Supabase, or the build quietly keeps the icon.
- Scrollable tables (`src/lib/scrollHints.ts`, started in `App.tsx`): any table wider than its box (`[data-slot="table-container"]`,
  `.table-scroll`, `.overflow-x-auto`) fades its right edge while there is more to the right (`data-more-right`, index.css) and shows
  "Swipe for more columns →" (phones) or "Scroll sideways for more columns →" underneath until scrolled once. Right edge only: the main
  stat tables pin the player column on the left.
- The off-season home links to Adam's iPhone app, Poolean (App Store id 6783053933), for party power rankings and the rules.

## Phone screen edges

The page uses the whole screen (`viewport-fit=cover` in `index.html`). Without it, iOS stops the bottom bar above the home indicator and
the page shows through below it. So anything at a screen edge pads with `env(safe-area-inset-*)`: the bottom bar, the page's bottom
padding in `App.tsx`, the body's sides (`index.css`) and the full-screen Wrapped view.

## Speed

Clip tiles loop the play silently at rest, like the profile header (`ClipBackdrop`: on screen only, two at most at once, still with Reduce
Motion or Data Saver; a backdrop that stops frees its slot for the next). Until a tile plays it shows the play's saved picture
(`posterOf` in `src/lib/clipShare.ts`, about 80 KB), and its clip downloads only when it is going to play, so tiles scrolled past cost
the picture alone. A tap plays with sound and controls, started inside the tap (iPhones allow sound only then) with the start time in the
address (`#t=`). The offline cache (`main.tsx`, `public/sw.js`) takes only the site's own files and fonts,
never videos or league data, and only after the page has settled. The first service worker taking control does not reload the page (only a new
deploy's worker does, for a returning visitor); that reload made a first visit load everything twice. Measured 2026-11-24 on a throttled
phone (slow 4G, 4x CPU): Games home 5.0 MB to 1.3 MB, about 4.3 to 5.2 s to the real page, mostly CPU; the league data is 45 KB gzipped.
Visitors' phones save the last league data they downloaded (`src/lib/viewerCopy.ts`, its own localStorage key, apart from the editor's
copy) and open on it at once (`cloud.early` in `App.tsx`); the fresh copy swaps in under the same page. A repeat visit on the throttled
phone shows the Leaderboard in 1.6 s instead of 4.4 s. With no signal the saved copy stays, minus any game it shows as live, with
"No connection. Showing the stats as of ..." (`SavedCopyNote`); start-up retries when the phone comes back online. A phone known to be an
editor's (`knownEditor`) never shows the saved copy first.
The race math (`raceWin`, `deuce` in `src/lib/race.ts`) and the live odds' pre-game share (`shareFor` in live.ts) keep their answers
(bounded tables), and the deuce loop stops once settled: a game page used to freeze about 3 s on a phone re-running them (the game
summary's work went from 692 ms to 36 ms, 2026-11-26). The heaviest remaining first-visit work is the classic win-share weights fit
(`computeWinSharesWeights`, about 100 ms). Since 2026-11-28 the phone keeps the fit in localStorage (`pooleanWinSharesFit`) with a
fingerprint of the exact regression rows, and reuses it while they match (same weights, about 1 ms); a new game changes the rows and
refits. Fonts are one Google stylesheet with `display=swap` and preconnects, nothing to gain there.
The odds with the ball (`ballOdds` in liveBall.ts) solve each table without repeating the whole thing (2026-11-28): the two values at a
score (A's ball, B's ball) are solved together, since an empty trip only hands the ball over, the win-by-2 corner (both teams past
`floor`) settles on its own, and then one pass from the top is exact. Same answers to six decimals; drama for every game went from 4.9 s
to 0.07 s cold. `possessionOdds` (shotChoice.ts) solves its pairs the same way. `pointsAdded(state)` for the whole league is kept per copy
of the league data like the per-game answers.
First-load script trimmed 2026-11-28 (977 KB to 875 KB): search (`SiteSearch`, loaded on first open; App owns Ctrl/Cmd+K), the
editor's `StoryPublisher`, and the Games home's award, Play of the Year, going-in, night preview and season headlines cards load lazily.
The headline code (`storylines.ts`, 83 KB) stays off the first load: `upcomingRsvp` lives in `src/lib/upcomingNight.ts` and
`RecordsCard` in its own file, so nothing eager imports `nightPreview.ts` or `SeasonCards.tsx`. Keep it that way when adding imports.
Speed pass on 2026-12-13 (same answers throughout; at 4x CPU against main, script time: Games home 1.5 to 1.1 s, Hall of Fame,
game page and night recap about 20% less, a first Player page visit shows its ranks at 1.6 s instead of 2.5 s): kept per copy of the
league data or per game object (`WeakMap`, since games are never changed in place): `gameClips`/`rawClips` (clips.ts), `timelineOf`
(oddsTimeline.ts, use it instead of `oddsTimeline(game, ballRates(state))`), `projectSeason` (projections.ts, `{ votes: false }` skips the
ballots), `ruleChanges` (rulebook.ts), `gameTrips` (possessions.ts). `ballOdds` (liveBall.ts) solves a table only down to the score asked.
League Rank (`quickRanks` in leagueRank.ts) shows Win Shares after the page paints when the win-share fit is not kept yet. The Games home
asks `nightGrade`, not the full `nightReport`. Empty-panel stills are picked on the first `artFor`. `formatDateDisplay` keeps one
formatter. Scroll hints measure every table before writing. Tried and dropped: an allocation-free win-share fit (no faster) and
skipping base-ui's `scrollIntoViewIfNeeded` (its layout only moves). Poolean's shared copy of clips, liveBall, oddsTimeline, rulebook,
drama, nightReport, format and possessions can take these with `scripts/shared-stats.mjs` (answers unchanged, so its expected file
stays).
The You page, same day: App keeps one filters object while the filters read the same (a fresh one every render made the Stats and
Player pages re-copy the league data into the classic layer and drop its stat table on every tab switch), and the pages call
`syncLegacyFor` (legacy.ts), which skips a sync of the same data under the same filters; `syncLegacy` itself always syncs. The
baskets-only win chance on the Player page's Winning tab is worked out only for a player with no play-by-play games. `loadsFor`
(dayLoad.ts) works out the night order once per copy of the data. legacy-core's `formatDateDisplay` hands off to format.ts. The build
ships the classic win-share fit (`buildSeeds` plugin in vite.config.ts runs `src/lib/buildSeeds.ts` through Vite's module
loader on the fetched league data; the page imports `virtual:win-shares-fit`); legacy-core uses it only while it came from the same
rows (`winSharesFitKept`, which the Player page's rank card asks), so after a new game or with other filters the phone fits as before.
At 4x CPU: You page first visit 1.7 to 0.9 s of script, its tabs History 296 to about 184 ms and Winning 277 to 96 ms, Stats History
480 to 245 ms. Poolean's copies of dayLoad and legacy-core can take these too (legacy.ts is not in the shared copy, so the virtual module stays here).
Second pass the same day (asked "anywhere else to speed things up", then "go with all of that"): the build also ships every game's drama
rating (`virtual:drama-seed`, `dramaSeedFor` in drama.ts, set by App with `setDramaSeed`), used only while `dramaKey` (a hash of every
game and the season start, about 12 ms at 4x CPU once per copy of the data) matches, since each game's drama learns from all the others;
the ticker works out a headline's clip when the bar first reaches it (in order, so the same clips and none twice); `bestClips` scores each
clip once a round. At 4x CPU: Hall of Fame 567 to 426 ms of script, night recap 915 to 678, Games home 1037 to 950, You page 802 to 775.
Every game page, night recap, the Games home, Hall of Fame, Stats and three Player pages read the same as main. Left on purpose: the
classic layer's deep copy (about 32 ms; its normaliser rewrites every event in place, so a shallow copy would change the page's own
data), base-ui's tab row measuring the page on mount (the layout only moves), and the first date formatter and string comparison
(the browser loading its locale data once).
The win impact model's fit (`fit` in winImpact.ts, run 91 times per `winImpact`: once, 60 resampled seasons, each night checked) keeps
its players in flat index arrays and typed weights since 2026-12-16: the same sums in the same order, so the same numbers, about three
times as fast; `winImpactFit.test.ts` holds it to the old fit exactly. Poolean warms it with the written reads.
The race to the target (`raceFrom` in race.ts) is a table of numbers filled back from the target since 2026-12-31 (it was a recursion keeping its
answers under text keys): the same sums in the same order, so the same answers to the last digit (`raceTable.test.ts` holds it to the old code), about
seven times as fast. Poolean's Hall of fame spent most of its opening there.
Avatars use 160px WebP copies (`public/photos/sm`, `playerThumbUrl`); run `scripts/photo-thumbs.sh` after adding a photo. The league
data is fetched with a plain request (`fetchPublic` in `src/lib/cloud.ts`) while the database library loads.

## Animations (2026-12-13)

Asked "any more animations to add?", then "I like all". Each plays once and stays still with Reduce Motion (or no IntersectionObserver):
- The replay ball (`src/components/ReplayBall.tsx` in GameReplay): flies from the spot to the team's rim when the replay moves on by one shot
  (playing or the forward arrow, not the slider), higher for longer shots, then drops through on a make, bounces off on a miss, and rolls over
  the sideline on a miss that went out of bounds (a turnover's `missEventId`).
- Leaderboard rows glide to their new places when Ranked by or the season changes (`useFlip` in `src/lib/flip.ts`, rows marked `data-flip`).
- Night grades land like a stamp the first time they are on screen, in turn down the night recap's column, and an A catches the light
  (`GradeStamp`, `useSeenOnce` in `src/lib/seenOnce.ts`).
- The Odds tab's chart draws itself from the tip to the final and the three biggest swings pulse as the line reaches them (`Chart` in
  OddsTimeline.tsx, `DRAW` 1.6 s).
- Milestones reached since the phone last opened its owner's page flip in with a "New" tag (localStorage `pooleanMilestonesSeen`; the first
  visit only takes note).

## Feel pass (2026-12-16)

Carried over from Poolean's (asked "do all"). `src/lib/feel.ts`, all still with Reduce Motion:
- Pulse to confirm (`pulse`): the tapped button (or, for summer goals, whose editor closes, the card) swells once with a ring when the answer
  lands: Pick'em votes (both), the opening-night RSVP, summer goals (now saved side by side, not one after another), preseason picks (both).
- Grow into the page (`installGrow`, `growPage`): a tap on anything marked `data-grow` (game cards in the game log, Explore tiles) notes its
  box, and the next page (`#main`, after `go()`'s scroll to the top) grows from it, 320 ms; the box is used once and only within 700 ms.
- Stage the focus (`spotlight`): the screen dims around one thing for 1.75 s: your newest night grade the first time this phone sees it on
  screen (localStorage `pooleanGradeSpotlight`), and each award revealed while the Season awards page is open (`data-award`).
`src/lib/feel.test.ts` checks the maths and the wiring.

## Saving over the cloud

"Overwrite the cloud with mine" and the live-game save that takes friends' baskets both keep clip reviews (by key) and replay flags
(by id) that the cloud has and the device's copy lacks (`keepCloudMarks` in `src/lib/keepCloudMarks.ts`), and the editor's screen
takes them too, so an older copy on another phone cannot wipe them (11 reviews were lost that way on 2026-11-26). A review deleted on
one device can come back if another device saves over it; that trade was chosen on purpose.

An old copy could still wipe newer data (2026-12-29: 117 of 171 clip reviews, Josh and Joe, a rule note and a video start went; found 2026-12-31). A phone
with unsent edits keeps the version they started from, but opening the page marked the newest version as seen, so the second opening saved the old
copy with no question. Now `refresh` in useCloud.ts leaves that version alone while edits are unsent (`take` for Overwrite only), an editor's refresh takes the
newer copy in, and the question says what the shared copy has that this phone lacks (`onlyInCloud`). `scripts/old-copy-rehearsal.mjs` (after a build, with
a league data file) opens such a phone three times and fails if anything is saved unasked: run it after touching useCloud.ts.

### The save guard in the database (2027-01-01)

Asked after the overwrites: "add the save guard", then "any other guards that may help". One trigger, `snapshot_league_state` (`supabase/history.sql`), on every save of the league row:
- Refuses a save that removes a lot at once (`league_state_too_much`: 2 games, 2 players, 5 clip reviews, 10 logged plays or 3 league rules; one delete at a
  time is fine, and a live or test game can be thrown away). Run over all 111 saved copies it would have refused two saves, both real accidents:
  11 reviews on 2026-11-26 and December 29. The page then says what would go, with "Use the shared version" or "Save mine anyway" (header `x-league-replace: 1`, good for one
  save; Past versions and Overwrite send it too). In SQL: `select set_config('app.league_replace', '1', true);` first, in the same transaction.
- Refuses an editor's page older than `min_page` and asks for a reload (`PAGE_VERSION` in cloud.ts). After fixing a bug in saving, raise both, the site first.
- Refuses anything without games and players, and deleting the row.
- Keeps a copy in `league_state_history` before any save that removes something or changes 3 or more games (else every 30 minutes). The newest 200 stay, and one a day for a year.
`scripts/restore-rehearsal.mjs` tests every rule (nightly too) and `scripts/old-copy-rehearsal.mjs` the page's side.

## Security

- Content Security Policy (`CSP` and the `security-meta` plugin in `vite.config.ts`): a meta tag in built pages only (GitHub Pages
  cannot send headers; the dev server needs inline scripts). Scripts only from the site, YouTube's player API and Cloudflare's visitor analytics (which
  Cloudflare adds to intel.poolean.net itself); data only to Supabase, the video bucket, R2 uploads (`*.r2.cloudflarestorage.com`),
  open-meteo and cloudflareinsights.com; pictures and videos from any https host. A new host the
  page talks to must be added there or the live site blocks it (`src/lib/csp.test.ts` checks the known ones). No inline scripts in
  `index.html`: the theme boot is `public/theme-boot.js`. Crawled clean on intel.poolean.net on 2026-11-26.
- The publishable Supabase key is public by design. Every table has row level security: league data and snapshots are written only by
  accounts in `admins`; votes, goals, picks and RSVPs only through their phone-key functions; push tables and private labels are
  closed to visitors. The `league_state_alerts` trigger function is not callable through the API.
- The `live-score` function takes actions from anyone with no sign-in or code (by design, so friends can score; Adam's Poolean app
  posts to it too). Supabase's leaked-password check is off (a dashboard setting, Authentication, the editor's account).

## Votes and predictions

Pick'em votes and preseason predictions belong to the phone that made them: `src/lib/deviceKey.ts` keeps a private key on the phone, and
the database functions `cast_pickem_vote` and `save_season_prediction` keep only its hash (`owner_hash`) and refuse changes from another
key (`supabase/pickem.sql`, `supabase/predictions.sql`). Direct writes to both tables are refused (only the read policies remain), so
the functions are the only way in.

## Opening night, predictions and the season keep themselves (2027-01-01)

Asked "Yes all" of three. Both sites lay these over the league data as they read it (`usePooled` here, `counted` in Poolean's intelLeague.ts, `fetchLeague` in
vite.config.ts); all in the shared copy. `src/lib/bookedNights.test.ts`.
- `src/lib/bookedNights.ts`: opening night is the first party booked in Poolean for the summer (May to September; a winter party is a night, never opening
  night), the typed date when none is booked, and the night that was played once the summer has a game. Every booked night reaches the calendar,
  `nights.ics` (`state.bookedNights`) and the reminder (the `game-alerts` function runs a byte-for-byte copy). Poolean shares them at
  `https://poolean.net/api/v1/nights`: each party's start and end only, never the address, notes, names or answers, and not a party for some people
  only. Read `state.openingNight` as before. Nothing laid over is saved: `settleNights` puts the typed date back (`typedOpening`), and Set Up Tonight writes
  through `typeOpening`.
- Preseason predictions are matched by year (`entriesOf`, `sameSeason`), and `save_season_prediction` keeps one key a year, so moving opening night
  keeps them. Opening night's "I'm in" answers stay with their date: people are asked again.
- The new season starts with the first finished game of a later year (`startedByItself` in newSeason.ts), never from a test game, one still live or one dated
  past tomorrow. The editor's next change saves it; until then `cast_bet` accepts the new season's futures. The "Start the new season" card is gone; the
  classic Data Management button still starts one by hand.

## New season

`startNewSeason` (`src/lib/newSeason.ts`) closes a season by recording dates only: the ended season goes into `seasonHistory` with its
name, and `currentSeasonStartedAt` moves to the new date. Games, players, labels and recordings (`masterVideos`, which every game video and
clip plays from) are never touched. It starts by itself with the first game (above). The classic Data Management button uses the same function;
it used to clear `masterVideos`, which on this site would have broken every game video. Rehearsed on a copy of live data (2026-11-24):
standings and award races start empty, season panels borrow the last 10 games with a note, records and all 153 clips are unchanged.
Season Wrapped follows the current season, so last season's Wrapped goes once the new season starts.
Rehearsed again on every screen of both sites with the clock in 2027 (2026-12-24, asked): text written by hand before the season began steps
aside or says it is about last season (`writtenBefore` in season.ts), `startNewSeason` drops the saved going/season/preview headlines (nights
stay), the "also count the last N" note and This season / All time sit above every tab of the Stats and Player pages and on the Standings,
season futures stay shut while a new season is due, the trailer button needs a play from this season, a pair is never both a best and a
worst duo, and a player with nothing filmed reads "No filmed games yet". Poolean picks the same games with `seasonOf` (its intelLeague.ts).

Pick'em also opens for live games until their first basket (`liveOpenForVotes` in `src/lib/pickem.ts`): most games go live the moment
teams are picked, so before this Pick'em never opened on a game night. Both live screens show "Who wins this one?" (`LivePickem` in
`src/pages/games/PickEm.tsx`) until then, and the vote counts in the Pick'em standings once the game is finished.

## How the numbers work, and runs

`#/games/how` (`src/pages/games/HowItWorks.tsx`, linked from the Games home and search) explains each model on a real moment, all worked
out live: the live odds on one basket (before, with it, and if the other team had scored it, starting on the basket that moved the odds
most; the pre-game read is `backtestPick`, from earlier nights only), runs against chance, Two-Way added up term by term from one
player's game with that player's outlier fences, Points added on one real trip, and the rulebook's history. `src/lib/momentum.ts`: the
rules give the ball to the team scored on, so baskets alternate and a plain shuffle makes every game look less streaky than chance. Each
game's longest run is judged against that game's own rates of scoring again right after scoring (a two-state chain, counted exactly).
The league check is how often the other team answers after one basket against after two or more in a row, compared plainly: that leans
toward finding momentum (stronger teams have more runs), while splitting it per game leans the other way (the hot-hand trap). On
2026-11-25: 54% against 52%, no sign of momentum. The hot hand is checked against each player's own shots shuffled within each game
(the basket that ends a game is left out). The game page's Shots tab has "Was that run real?" (`src/components/RunCheck.tsx`), under "Replay the game"
(`src/components/GameReplay.tsx`, `src/lib/replay.ts`): every shot in order on one court with a net at each end (Team A shoots at
the bottom net, Team B at the top one; both share the whole court, each spot measured from the team's own net, so long shots reach past
halfway) (filled for a make, a ring for a miss, team
colours), the score after it, play at 1x or 2x, step, a slider and a Watch link.

## Rules page (2026-11-28)

`#/games/rules` (`src/pages/games/RulesPage.tsx`, an Explore tile and in search; the rules search box was removed 2026-12-07, asked): "Make the rules better" (editor only since 2026-12-08, asked; Poolean no longer shows it) (`src/lib/ruleIdeas.ts`: `ruleGaps`,
questions the rulebook does not answer yet, game length, uneven teams, first possession, after free throws, held ball, stalling, each with
what the games show and each dropping off by itself once the rulebook text matches its pattern; `ruleIdeas`, numbers with a suggestion:
where missed 3s and 2s go, points a shot for 3s against 2s, replay verdicts, fouls and roughness free throws), then the whole rulebook with
the league's clarifications under each section (`state.ruleNotes`, type `RuleNote`, tied to a section by title; the editor adds and
removes them on the page). Each open question has "Answer it" for the editor: the answer is added under the question's section
(`Gap.section`) with `gap` set to its key, which takes it off the list. Since 2026-12-08 (asked: "auto added to the rules not just a little blurb")
every `ruleNotes` entry shows as a rule line of its section (`LeagueRule`; a section with sub-sections gets a "League rulings" sub-section),
not a clarification box, and Poolean's Rules tab merges the same lines into its rulebook by section title (`withLeagueRules` in its `src/lib/leagueRules.ts`), and the first time
an admin opens that screen it writes the missing ones into Poolean's stored rulebook through `/poolean/save-rules` (asked 2026-12-08: added
to the rulebook in Poolean as well). A note whose text is already in a section's lines is not shown again here (`normRule`). Suggestions only: the rulebook itself is Poolean's. This site cannot write to it (2026-11-28: Adam's
`/poolean/save-rules` is admin-only on his PocketBase and replaces the whole rulebook), so the editor gets "Send these to Adam"
(`rulesForAdam`: every clarification grouped by section in rulebook order, through the share sheet or clipboard) to paste into his rules
editor; once he publishes, scripts/rulebook.mjs picks it up within the hour. A real suggestion inbox would need an endpoint in his app. On 2026-11-28: 3s are worth 0.50 points a shot against
0.80 for 2s, and 44% of missed 3s go out of bounds against 21% of 2s.

## Rule suggestions from players (2026-12-29)

Asked "Add a rule recommendation or clarification form for non admins", then "Can't we make it completely in poolean": players send, take back and
get answers, and admins answer, in Poolean's Rules tab on Poolean's own server (AdamMirmina/poolean#294, live 2026-12-29). The form, the
editor's inbox and the count on the Rules tile here were taken down the same day; the Rules page links there. The old list
(`rule_suggestions`, `supabase/ruleSuggestions.sql`) was empty and is still up, since a phone on that morning's version sends to it: check it for
rows, and ask, before dropping it. A sit-out in place of the three-foul ejection and a hands-on-the-ball line for
held balls were pitched the same day and turned down: do not re-pitch them.

## Trial rules (2026-11-28)

`src/lib/ruleTrials.ts`, card `src/components/RuleTrials.tsx` on the Rules page (editor starts a trial with a name, what changes and a first
night, adds or removes nights, deletes it; visitors see trials and results). `state.ruleTrials` (type `RuleTrial`: name, detail, dates).
A trial's nights' filmed games against every filmed game under no trial, through `compareGames` (pulled out of ruleImpact.ts so the
rulebook card and trials share it; it now also has "3s made" and "Shots that are 3s"), shown with `ImpactRowsTable` (RuleChanges.tsx)
headed Usual and Trial, after `MIN_SIDE_GAMES` (3) filmed trial games. A night belongs to one trial at most. The night recap notes a trial
night with a link to the Rules page (`trialOn`).

## Rulebook and rule changes

Poolean's rulebook (Adam's app) is tracked in `src/data/rulebook.json` by `scripts/rulebook.mjs`, run hourly by
`.github/workflows/rulebook.yml`: it reads `https://poolean.net/api/v1/rules` when that exists, else the published
`https://poolean.net/data/rules.json` (a copy committed in Adam's repo, which does not follow edits made in the app until he publishes
it), and adds a dated version when the text changes. A `from` date can be corrected by hand when a rule changed on a game day before
play. The 2026-12-07 version was typed in by hand from Ben's screenshots of the app's Rules screen (game length, rock paper scissors for the
first ball, last touch out of bounds, loose balls, three fouls and you are out, one free throw per penalty and the shooting team keeps the
ball; the Rough play section and the majority rule for disputed calls are gone) because rules.json was not republished; its hash is
`hashOf` of that text, so a published copy with the same words is seen as unchanged. It carries `sameMath: true` (its scoring,
possession and boundary lines only write down how games were already played), which keeps `sameMathRules` pooling across it. The
league's clarifications the same day answered held ball (no jump balls, they grapple for it) and uneven teams (nothing changes). The
2026-12-08 version is merged by hand (asked 2026-12-09): Adam's republished rules.json was his 2026-11-14 file plus those two rulings, so
it lacked the app's 2026-12-07 edits; Ben chose, part by part, whichever version had more (the three 2026-12-07 lines, Loose balls, three
fouls, the 2026-12-07 free throws; the file's Rough play, majority rule, Unnecessary roughness (made one free throw, asked) and fuller Contact). The stale file's hash is in
`book.ignored`, which scripts/rulebook.mjs skips, and AdamMirmina/poolean has the merged text for his rules.json. `src/lib/rulebook.ts` matches each game to the version on its date, diffs versions line by line and sorts each change by section
(scoring, possession, boundaries, defense and contact, other). Only scoring, possession and boundaries split the model rates
(`sameMathRules`, used by `epa.ts` and `shotChoice.ts`, leaning on every game until the new rules have 8); the expected changes are to
defense and contact, which leave the math pooled. Once the rulebook has changed: the Filters menu offers "Only games under the current
rules" (`toggles.currentRules`, applied in App to the Leaderboard and Player pages only; written text steps aside), the Leaderboard's
Trends tab shows "Did the rule change work?" and the How page shows what changed (`src/components/RuleChanges.tsx`,
`src/lib/ruleImpact.ts`: fouls, roughness free throws, steals and live-ball turnovers per 10 trips, heavy contests, defenders beaten,
shooting, points per trip, offensive rebounds, out of bounds, trips per game, over every filmed game, with gameFlow.ts verdicts).

"Did the rule change work?" compares with the last rules anyone played under (`playedChange` in rulebook.ts, 2026-12-31): versions with no filmed
game between them are folded into one change. The rulebook changed five times in December 2026 with no games, so "before" would have stayed 0.

League rules added 2026-12-29 (asked: "are there any NBA vs FIBA rules we should clarify", then "3 4 and 5"), as `ruleNotes`: nobody can
touch the ball while it is on the rim or right above it, and anyone can once it comes off (the NBA's rule; FIBA's, free once it touches the rim, was
up for a few hours, but on a short hoop with no 3 seconds anyone could wait there and swat it), goaltending by the shooter's own team is no basket and the other team's ball, and a 3 needs the
head and shoulders behind the line, a 2 if in doubt. When Poolean's rulebook picks them up, give that version `sameMath: true`: the Scoring line
only says how a 3 is judged. There are no shooting fouls, and the fouled team keeps the ball after the free throw to put people off fouling:
do not suggest changing either.
Unnecessary roughness is one free throw (Ben, 2026-12-09 and again 2026-12-29, "should stay 1"). Poolean's published copy went back to two on
2026-12-09, so the 2026-12-09 version here is corrected by hand (the one before it then matched 2026-12-08 and was dropped) and those copies' hashes are in `book.ignored`. The no-shooting-fouls line is a
`ruleNotes` entry too.
Goaltending (Ben, 2026-12-29): the rulebook's "downward path, or with a reasonable chance" made every block goaltending, so the 2026-12-29 version says on
its way down, above the rim and with a chance, and a rising shot can be blocked (the published copy before it is in `book.ignored` until Adam merges
the same wording). Lobs are a `ruleNotes` line: once a teammate reaches for the ball it is a lob and either team can play it anywhere but on or right
above the rim. Rules for deciding close replays without a ref were pitched and turned down the same day: do not re-pitch them.
With a ref (asked the same day, a `ruleNotes` line under Fouls and penalties): one review a team per game, kept if the call is overturned, and the
ref's call stands unless the video clearly shows it was wrong. The app does not count reviews.
Contact (asked the same day, a `ruleNotes` line): shoving a player off the ball with extended arms is a foul; leaning and boxing out are fine. Limits on
on-ball hugs and a written penalty for off-ball contact were pitched and not picked.
No hugs is the first trial rule (`ruleTrials`, `trial-nohugs-20261229`, asked the same day), set for opening night, 2027-06-01: hugging on the ball had become
the only defense and wore people out. Pushing the player with the ball is allowed, holding them is not (Ben: "cut just one of pushing or hugging"); one warning each, then a hug is a foul. If the league keeps it, the cuddle bear
rule comes out of Poolean's rulebook (Ben: it "doesn't need to survive"). Since 2026-12-31 (asked) it follows the first party by itself: `firstOf: "2027"` on a
`RuleTrial` and no typed date. `trialNights` (ruleTrials.ts) gives the summer's first day with a game, until then the party booked in Poolean (its Rules
tab only), else opening night. Read a trial's nights through `trialNights`, never `dates`. New trials offer it while opening night is ahead.

## Points against true shooting (2026-11-30)

`src/lib/shotVolume.ts`, card `ShotVolumeCard` (`src/components/ShotVolume.tsx`) on the Stats page's and the Player page's Shooting tabs,
after the classic panels (asked: "efficiency x shot volume, I meant points and TS"): points a game across, true shooting up (points over
twice the shots, free throws at 0.44), from `computeLeaderboard` under the current filters, players with `MIN_GAMES` (2) filmed games, a
ring and italics under `THIN_SHOTS` (25) shots. Dashed lines at the median points a game and the league's true shooting over everyone
shown name the four corners (`CORNER_TEXT`). A table with the same numbers sits under it; the Player page picks out its player. In
Poolean's shared copy (`shared/stats/shotVolume.ts`, `ShotVolumeChart` there) and checked exactly by its shared-stats test.

## Scoring when guarded (2026-12-12)

`src/lib/guardedShooting.ts`, card `GuardedShootingCard` (`src/components/GuardedShooting.tsx`) on the Stats page's and the Player page's
Shooting tabs after Points against true shooting (asked: "new stats or insights", then "do all but some are definitely redundant": of five
ideas, second chances, lead safety, heaves and passing chemistry were already answered by Second-Chance Conversion, the live odds and
Comeback Tracker, Deep Shot Check and the Passing Chemistry grid, so only this one was built). Each player's points a shot open (no contest,
light, or the defender beaten) against guarded (medium or heavy), 2s and 3s, over `qualifyingGamesForPlayer`, `MIN_SIDE` (5) shots each way,
ranked by guarded points a shot leaned on the league's by `LEAN` (8), italics under `THIN` (12) guarded. The classic "Shot Types: Open vs.
Contested" splits the league by shot type, not by player. In Poolean's shared copy (`shared/stats/guardedShooting.ts`, `GuardedShootingTable` there, AdamMirmina/poolean#178) and checked exactly
by its shared-stats test. On 2026-12-12 the league made 0.85 open and 0.61 guarded; Ben led guarded (0.80 on
15), Adam dropped most (1.05 to 0.45).

## Shot choice and shot making, best trios (2026-12-16)

Asked "do all but the pre season ones" from a day's list of ideas.
- `src/lib/shotQuality.ts`, card `ShotQualityCard` (`src/components/ShotQuality.tsx`) on the Stats page's and the Player page's Shooting
  tabs after Scoring when guarded: each shot's expected points from its kind (3, close 2 within `CLOSE` 30 or a dunk, far 2) and how
  guarded it was (open, medium, heavy), each cell leaned on its band and the band on the 2 or 3 by `LEAN` 10 shots. Choice is a game's
  expected points less the same shots at the league's points a shot; making is points scored less expected. Over
  `qualifyingGamesForPlayer`, `MIN_SHOTS` 20, italics under `THIN` 40. On 2026-12-16 (even teams): Ben +0.26 choice and +0.86 making,
  Adam -0.86 and +0.78, Zach +0.17 and -1.17.
- `src/lib/trios.ts`, card `TriosCard` (`src/components/Trios.tsx`): a view of the Stats page's Matchups block, and "<name>'s trios" on
  the Player page's Matchups tab. Every three players on the same team over every result (the old site's list, then this site's games),
  `MIN_GAMES` 3 together, the win rate leaned toward even by `LEAN` 4 games, against the average of the three players' own win rates.
  Every result counts whatever the filters, like records. On 2026-12-16, 10 trios had 3+ games.

## How good were the odds? (2026-12-16)

Asked "how can we make odds and dream matchups more accurate", then "do all". `src/lib/oddsScore.ts`, card `OddsScoreCard`
(`src/pages/leaderboard/OddsScoreCard.tsx`, first on the Models tab): every result's pre-game read called from earlier nights only
(`preGameCalls`: the old site's results not also this site's games, then this site's finished games) and every filmed game's live odds
averaged over the tip and each basket (`liveLoss`, the Odds tab's own line via `timelineOf`), scored by log loss (coin 0.693) per night and
in total. `src/lib/scorecard.ts` is something else (the saved pre-game predictions). Also a temperature check on the read
(`temperatureCheck`: each night's temperature fitted on earlier nights only): on 2026-12-16 it scored 0.462 against 0.444 as it is, so the
read was left alone; the card says when that flips. Then: 44 calls, favourite won 33, read 0.444, live odds 0.472 over 9 filmed games.
The balancer switches to the form rating by itself once form has called more winners than the read over `READY_AT` (30) games
(`formLeads`, `formGapOf` in formTeams.ts: each pair of teams' form gap as points of win chance through `winChanceWith`); BalanceTeams says
which one ranks.

## Player sim, a challenger to the read (2026-12-18)

Asked "could we use this sim style to optimize our dream games and odds?" (a 1-on-1 NBA sim: six ratings a player, games played out
10,000 times), then "Yes" to building it as a challenger. `src/lib/playerSim.ts`: every player's six ratings from the finished filmed
games (`simModel`), each leaned on the league: inside (close 2s made, log-odds against the league), shooting (far 2s and 3s), perimeter
and rim (what the shooters they guarded made, `defendersOf`), handle (live-ball turnovers a touch) and boards (offensive rebounds per
team miss, the stand-in for size), plus touches a game and shot mix. `simChance` plays `RUNS` (10,000) seeded games trip by trip under our
rules (to the target, win by 2, the ball to the team scored on): a shooter by touches, a turnover by handle, a kind of shot by mix, a
random defender (a spare offensive player means an open shot at the league's open edge), make by shooting against the defender, misses out
of bounds at the league's rates or kept by the team's boards. `simCheck` calls each filmed game from earlier nights only against the
read (`backtestPick`); `ready` at `READY` (20) games with lower log loss. The dream matchup (`sim`, `simUsed` on `Dream`) shows the sim's
number under the chance and takes its chance from the sim only once ready. Models tab: "Player sim against the read" (`PlayerSimCard`,
the score and every player's ratings as rates). On 2026-12-18, 7 calls: sim 0.84, read 0.76, a coin 0.69, so not used; `LEAN_SHOTS`
40 (15 was far too sure, 1.05; 7 games cannot choose it). About 50 ms a matchup on a laptop. Ratings come from even-team games only unless the Filters menu includes uneven ones (asked 2026-12-18: "use player evals from only even games"; `sizeAllowed`, caches keyed by the filters): a spare player inflates the bigger side's shooting and touches. Every game is still called, from the allowed games before it, so the check fell to 2 calls (July 29 is all uneven, so August 10's five games have nothing before them); Michael and Sean have only uneven film and rate as average. In Poolean's shared copy since 2026-12-18 (asked "Port it to Poolean"): `playerSim` is in
`scripts/shared-stats.mjs` FILES (dreamMatchup.ts imports it), Poolean's Dream matchup shows the same line and its Stats Models topic has
"Player sim" (`PlayerSimCard` in its IntelModels.tsx), and the shared-stats answers include each dream matchup's `sim`.

## Six ideas (2026-12-17)

Asked "what next", then "do all" of six pitched ideas:
- The odds in Pick'em: `pickemStandings` (pickem.ts) gives each voter `odds` (the odds' right calls on the same games) and `beat` (games
  they called right that the odds missed), from `oddsPick` (the saved pre-game call, else `backtestPick`). The standings rank an italic
  "The odds" row among the voters, and a row says "beat the odds N". It replaced the one line under the standings.
- Take the 3? (`src/lib/takeThree.ts`, `src/pages/live/TakeThree.tsx`, both live screens while the game goes on): within `LATE` (6) of the
  target, each team's break-even 3 rate at the score (`breakEvenThree` with its players' shooters averaged) against how often they make
  3s, "take the 3", "take the 2" or "either one" (within 2 points).
- How many games fit? (`src/lib/nightPlan.ts`, `src/pages/games/NightPlanner.tsx` on Set Up Tonight): minutes a point from every game with
  a known length (live `startedAt`/`endedAt`, else its stretch of the recording; stopped-early and test games left out), the median gap
  between games in one recording or night (3 minutes without any), how many games to N fit before a finish time, and the target that fits
  a wanted number.
- What if the rules changed? (`src/lib/whatIfRules.ts`, `src/components/WhatIfRules.tsx` on the Rules page after Trial rules): 3,000
  seeded games at the league's trip rates under a chosen target, 3-point value and win-by, against today's rules: trips and minutes a
  game, how often a 70% favourite wins (its edge fitted under today's rules), points from 3s. It assumes players shoot the same; it cannot
  know how they would change their shots.
- League twins (`src/lib/leagueTwins.ts`, `LeagueTwinsCard` on the Player page's Matchups tab): the closest style in this league and the
  most unlike one, on the "Plays like" traits (`traitVectors`, exported from nbaComps.ts, same minimums), what twins share and the trait
  the opposite differs most on.
- Share the summary at the final: the friends' watch screen shows the game page's summary lines and "Share the summary"
  (`GameSummaryCard`) once the game ends. The editor's screen goes to the night recap on finish, so it has none.

## Then against now, and shooting by the score (2026-12-17)

Asked "45" of six pitched ideas.
- Then against now (`src/lib/thenNow.ts`, page `#/games/then/<ben~now,zach~peak>.<ben~start>`, `src/pages/games/ThenNowPage.tsx`, an Explore
  tile and in search): a dream matchup across time. Each player's versions come from the form rating's history (`versionsOf`): now, their
  start after `START` (3) filmed games (only with 3 more games after it), and their peak, the best rating after the start that beats both
  now and the start. Teams must be even in size (the form rating is against an average player). Team A's chance is the summed form gap
  through `winChanceWith` at `DEFAULT_TARGET`, with a range from each rating's sd (`RANGE_Z`); one game is played out by the dream
  matchup's `playGame`, each version's profile from the games up to its date. On 2026-12-17 (6 filmed games at most for anyone) only
  Adam and Zach had a start and Adam and Alex a peak.
- Shooting by the score (`src/lib/scoreSplits.ts`, `ScoreSplitsCard` in `src/components/ScoreSplits.tsx` on the Stats page's and the Player
  page's Shooting tabs after Shot choice and shot making): each 2 and 3 gets the score before it from the shooter's side (`situationsOf`,
  logged order or video time when every shot has one), ahead, tied or behind, and late when either team is within `LATE` (4) of the
  target (none in a game stopped early). A player's points a shot in each against their own, leaned toward none by `LEAN` (8) shots,
  shown from `MIN_SIDE` (6), players at `MIN_SHOTS` (20), italics under `THIN` (12). Tied is in the league line only (it is mostly the
  first shot). On 2026-12-17 the league made 0.86 a shot ahead, 0.55 behind, 0.67 late.
Both are in the shared copy for Poolean.

## Four ideas (2026-12-17)

Asked "1356" of six pitched ideas.
- Season futures (`src/lib/futures.ts`, `SeasonFuturesCard` in `src/pages/games/Futures.tsx` in the Games sidebar after the award race):
  a phone bets on who leads MVP, Best player and Defender at the season's end (`awardOdds`) and which season team takes the title
  (`titleOdds`), priced at the odds when the bet was last changed (`stateAt` its `updated_at`: earlier days' games plus that day's games
  already ended), paying `100 x (outcome - chance)`. Settled once the season closes (`seasonHistory`) or a set has a champion, counted on the
  Betting board on the closing day. Saved through `cast_bet` kind `future` (migration `bets_season_futures`: no live game, the season or
  open set as game_id, a finished game in the season, the pick a player or one of the set's teams). Hidden in the off-season and before
  the season's first game. It shows award chances to everyone, which the 2026-11-28 choice kept editors-only; ask before changing that.
- Ring rust (`src/lib/ringRust.ts`, `RingRustCard` in `src/components/RingRust.tsx`, a view beside Do players tire? on the Stats page's
  Trends tab, and a "Back after a break" line on the night preview): points a shot and made share by days since the player's last
  game, league and per player.
- Where each player adds value (`src/lib/valueMap.ts`, `ValueMapCard` in `src/components/ValueMap.tsx` on the Player page's Shooting tab
  after Shooting by the score): Points added (`playValues`) by court zone against the league's per shot.
- Battle of the boards (`src/lib/boardBattles.ts`): who won contested rebounds between two players over every filmed game; Who should
  guard whom adds "Boards: Adam 5, Zach 1" to an assignment. The classic Rebounding tab already had the league-wide versions.
- The 3-point line is straight across the pool at `THREE_LINE` 60 (`src/lib/court.ts`; every logged 2 sits short of it and every 3
  beyond, checked by court.test.ts on live data), not an arc. The film room's court and the value map draw it that way.

## Weekly fantasy and where misses go (2026-12-17)

Asked "how would 1 work, should be like weekly with repeat players", then "players need salary caps and different values", "Build both".
- Weekly fantasy (`src/lib/fantasy.ts`, `FantasyCard` in `src/pages/games/Fantasy.tsx` in the Games sidebar after Season futures, and
  `LiveFantasy` on both live screens): each week (Monday to Sunday, New York dates, `weekOf`) a phone picks `ROSTER` (3) players under
  `CAP` ($15,000), never themselves; players are not exclusive and repeat week to week. Salaries (`salaries`, frozen per week: only games
  before it, each player's last `RECENT` 10, points a game leaned by `LEAN` 3 games on what the rest of the record says: `ratingsBefore`,
  the power ranking blended with every result before the week as the read does, turned into points a game by a line fitted over players
  with games here; asked "players with any data should be priced according to that", so only a player with nothing on record is at the
  league average, `basis` "none") run from $3,000 to $7,500 around $5,000, in hundreds. Scoring (`SCORING`): win 3, point 1, and in filmed games assist 1.5, rebound 1, steal and block 2, turnover -1 (`gamePoints`
  from `playerLine`). A week locks at its first basket (`isLocked`); the picker then moves to next week, and rosters stay hidden until a
  week locks. A roster over the cap scores 0 (the database cannot price it, so the page checks it from the league data). Weekly winners
  and a season total (`standings`, weeks from the season start, a week counted once it ends). Shown in season and from the week before
  opening night's week (`fantasyOpen`). Saved through `save_fantasy_pick` only (`supabase/fantasy.sql`, migration `fantasy_picks`:
  phone-owned like Pick'em, the current or next week's Monday, not locked, three different players, not the voter); checked on
  2026-12-17 in a rolled-back transaction. Backed up nightly with the rest.
- In Poolean (AdamMirmina/poolean, branch `ben/fantasy-misses`): `fantasy`, `missMap` and `valueMap` are in the shared copy; Poolean's
  `src/lib/fantasyStore.ts` reads and saves the same `fantasy_picks` rows through `save_fantasy_pick` with the predictions' phone key
  (`phoneKey.ts` there), so a roster made on either side counts once. `fantasyOpen` lives in fantasy.ts so both sides hide it alike.
- Where misses go (`src/lib/missMap.ts`, `MissMapCard` in `src/components/MissMap.tsx`, last on the Stats page's and the Player page's
  Shooting tabs): every filmed miss by zone (valueMap.ts's zones), out of bounds, kept by the shooting team or taken by the defense (as
  Points added counts them), a court with each zone's out share and a table. A player's shares lean on the league's by `LEAN` 8 misses,
  italics under `THIN` 10. On 2026-12-17: missed 3s from the left went out 51%, close 2s 17%.

## Preview hidden features (2026-12-17)

Asked "let me test any feature that stays hidden". The editor's menu has "Preview hidden features" (`src/lib/preview.ts`, kept on the
phone as localStorage `pooleanPreview`, editors only: App applies it in admin mode). While on, weekly fantasy, season futures and finals
night show whatever their gates say (`fantasyOpen`, the season's first game, `FINALS_ON`), each with `PreviewNote`
(`src/components/PreviewNote.tsx`), and a bar under the header turns it off. Example data where the league has none: a drafted season-team
set (`EXAMPLE_SET`, four teams, the 2027 captains, everyone else dealt by power ranking like a snake, from the first game's date) when no
set is open (`withPreview`), and three example fantasy rosters under the cap on the latest week with games (`exampleFantasy`, voters
"example-1..3", shown as "Example 1..3"). Nothing reaches the database or the league row: `saveFantasy`/`loadFantasy` and
`castBet`/`loadBets` keep and read a local list (`previewSaves`), App's `update` goes to `previewEdit` (overrides by top-level key, in
memory, never `persist`), the classic tools' change event is ignored, and Publish, Overwrite, backups and past versions use the real data
(`real` in App). Trades are hidden for the example set (they go through the season-draft function). Turning it off throws all of it away.
`src/lib/preview.test.ts` checks that preview never calls the database. The example builders live in the shared copy
(`exampleSeasonTeams` and `EXAMPLE_SET` in seasonTeams.ts, `exampleFantasy`, `isExampleVoter` and `exampleName` in fantasy.ts), so
Poolean's practice party shows the same: there it is the switch, since practice already keeps everything on the phone.

## Is a 3 worth it?

`src/lib/shotChoice.ts` and the card `src/components/ThreeWorth.tsx` (Leaderboard and Player Shooting tabs): how often a 3 has to go in
to beat a 2 at common scores, for the league and each player. Win chances come from a race to the target that knows who has the ball
(each trip scores a 2 or 3 at the league's per-trip rates, the ball changes hands after every trip, even teams). A miss is the other
team's ball unless the shooting team rebounds it; a turnover with `missEventId` is a miss ruled out of bounds. Missed 3s go out of
bounds about twice as often as missed 2s (44% against 21% on 2026-11-25) and come back half as often (12% against 25%), which raises the
bar for a 3 by about 2 points; most missed 2s are lost too. Player rates lean on the league's by `PRIOR_SHOTS` (15); only where a
player's misses go is their own, since rebounds depend on teammates.

## Points added

`src/lib/epa.ts`, cards in `src/components/PointsAdded.tsx` (Leaderboard Overview, Player Overview) and a walk-through of one real trip
on the How page: the football idea of expected points added. A trip is worth the league's points per trip (`ep`, about 0.63 on the
games the stats count); each play is scored by how far it moves that. A miss is worth nothing if it goes out of bounds, else the
in-bounds rebound rate for that shot times `ep`; the rebound settles the rest. A live-ball turnover costs `ep`, forcing one earns it, and
the defenders on a shot take the other side of its value (split when two guarded it). Assisted makes split 65/35 (`CREDIT` in
insight.ts). Over the league the offense's credits sum to zero once rebounds nobody is credited with are put back (`epa.test.ts`).
Win chance added (insight.ts) uses the race to the target from the pre-game read (`winProbabilityFrom` with `backtestPick`) on the score
alone, without the live odds' learning which team is better (that would credit early baskets twice; measured 2026-11-26: first-third
baskets +13.9 with the learning against +9.2 without, last third +13.1 against +13.2).
Win chance added, every play (asked 2026-11-27; `src/lib/wpaPlays.ts`, card `src/components/WinChancePlays.tsx` on the Leaderboard
Overview, the Player page's "Win chance added" tab, which falls back to baskets only for a player with no play-by-play games): the win chance from `possessionOdds` (shotChoice.ts, knows who has the
ball, first to the game's target, win by 2, the league's trip rates, even teams, no pre-game read), applied to every play from
`playValues` in video-time order with the free throws. Splits like Points added: shooter 65/35 with the passer, the defenders (and a
blocker) take the other side of the shot, an in-bounds miss is valued at the usual miss (`keep2`/`keep3`) and the rebound settles the
rest (credited only to the rebounder, so it counts once), a live-ball turnover to who lost it and the other side to who forced it, free
throws' points to the shooter. Only games with every play's video time count. `wpaPlays.test.ts` checks the credits add back to the
game's whole win-chance climb. On 2026-11-27, 6 games: Evan +101, Ben +59, Adam +58; Alex went from +29 on baskets only to -30 and Zach
from +3 to -40, mostly turnovers.
Clutch squared (asked 2026-11-27, "weighted by stakes"; moved onto the every-play model the same day): `clutch2` on
`winChancePlays`' rows (wpaPlays.ts). Each credit adds its share of the play times the play's whole swing (`d * |whole| * 100`), so the
sign stays with the play (a turnover at game point takes a lot away) and a shared play is not squared smaller; a 30-point swing is 9
clutch points and counts 36 times a 5-point one. Also `bigPlays` (swings of `BIG_SWING` 0.15 or more their team's way, with them in the
play) and `biggest`. `ClutchSquaredTable` (`src/components/ClutchSquared.tsx`) is the second view of the Win chance added card, and a line in the Player
page's "Win chance added" tab. On 2026-11-27: Evan 8.5, Adam 6.8 ... Viraj -7.1.
Form rating (asked 2026-11-27, DARKO-style; `src/lib/form.ts`, `src/components/FormRating.tsx`: a card on the Leaderboard Overview and a
chart on the Player page's Overview): each part of Points added per game (shots, passes, turnovers, offensive rebounds, defense, from
`pointsAdded(state, { only })` per filmed game) followed with a Kalman filter (`filter`): start at the league average with the talent
spread as the uncertainty, each game moves it by spread^2 / (spread^2 + noise^2), noise per part measured from the games (within-player
variance). Until `FORM_MEASURE_AT` (20) filmed games the spread is noise / sqrt(`PRIOR_GAMES` 8), since early measured spreads predicted
worse (strict check 20.4 against 16.6); from then each part's measured spread (method of moments, floored). `DRIFT` 0 (recency weighting
was slightly worse on 3 nights; recheck at 20). Range is 1.28 sd (about 80%). Strict check on 2026-11-27 (each night predicted from
earlier nights only, 43 player-games): 16.3 against 16.8 for the props' lean-by-3-games average (squared miss); `src/lib/form.test.ts`
reruns it with live data. Shown only; it feeds no prediction yet (the pre-game model waits for about 100 games).
Who's improving (asked 2026-11-27; `src/lib/improving.ts`, `src/components/Improving.tsx`): each player's form rating now against
before their last `LATELY` (3) games, and the part (`FormPoint.parts`) that moved most; players need more than 3 filmed games. A card on
the Leaderboard's Trends tab, and a closed "What the numbers say" fold (top 3) on the Most Improved (this season) ballot card. On
2026-11-27 Adam led (+0.5, mostly defense).
Form rating and the team balancer (asked 2026-11-27; `src/lib/formTeams.ts`): the balancer (`BalanceTeams.tsx`) shows each split's combined
form rating beside its odds but still ranks by the pre-game read (which waits for about 100 games). `formVsRead` scores both on every
filmed game, each called from earlier nights only (did the side with more form win; did the read's favourite win); the Models tab card
`src/pages/leaderboard/FormVsReadCard.tsx` shows it and says when `READY_AT` (30) games are in. On 2026-11-27: 8 games, form 5, read 4,
too few. Switch the ranking only if form leads at 30, and check closeness of games too, not just winners.
Do players tire? (asked 2026-11-27; `src/lib/fatigue.ts`, `src/components/Fatigue.tsx`: a card on the Leaderboard's Trends tab and
"Early or late?" on the Player page's History tab): each night's games in order (`nightOrder`: live `startedAt` when every game has one,
else the recording's part number parsed from its name, "pt 2" after "pt 1", since recordings store no start time, then `videoStart`),
then the league's points a shot, made share and turnovers per 10 trips by game number (1, 2, 3, 4+), with the old win-loss table by games
already played that day over every result folded inside (`dayLoad.ts`, once its own Situational panel), early (games 1 to `EARLY` 2)
against late with a twice-the-standard-error check, and each player's Points added a game early against late, leaned toward no
difference by `LEAN` 3 games. On 2026-11-27: 0.71 against 0.68 points a shot, within chance; Zach better late, Ben and Evan early.
Who makes you better (asked 2026-11-27; `src/lib/teammates.ts`, `src/components/Teammates.tsx`): on the Player page's Matchups tab, each
teammate's lift on the player's Points added a game (filmed games with them on the team less without, leaned toward no difference by
`LEAN` 6 games, only with `MIN_TOGETHER` 2 games together and apart, else "too few" or "no film"), baskets either set up for the other,
and the record together over every result (`recordTogether`: the old site's list, then this site's results after it ends). The team
balancer's option cards add "Good fits kept together" (`strongPairs`: both players' lifts averaged, 0.5 or more) with the pair's record.
Shown only; nothing ranks by it. On 2026-11-27 (9 filmed games) the samples are tiny: Zach +1.8 with Adam, though they are 5-15 together.
Wins added (`src/lib/winsAdded.ts`, a column and a line on both Points added cards): points added per game turned into wins against an
average player (not a replacement level: in a league of about a dozen friends that would only single out whoever plays least). A team
whose player adds d points over an average game (PER points) gets half plus d/(2 PER) of the scoring, and `raceWin` with the league's
point mix to the usual target turns that into a win chance (about 6% a game per point, to 16). Editors see it now, marked as a preview;
everyone sees it from `WINS_SHOW_AT` (15) filmed games. Players under 8 games are in italics.

## Season preview (2026-11-28)

`src/lib/seasonPreview.ts`, page `#/games/preview` (`src/pages/games/SeasonPreviewPage.tsx`; a card on the off-season home, an Explore
tile while the hub shows, and in search). Every player with `MIN_PARTIES` (3) parties last summer (or 3 games this site's season), most
parties first: last summer's record, parties, power-ranking #1 nights and best rank (the old site's season card), the voted awards they won
(pastAwards.ts), their place in last summer's power rankings (`powerRank`: average nightly percentile, worked out exactly from the season's nightly `rankings` since the card's `powerPct` is rounded,
among
regulars, ties shared; nights ranked first are only ever a count out of their parties, so it never reads as the season's #1; corrected
2026-11-28 after Ben read as #1 when Phillip is), points a game in filmed games, form rating going in, the trend at the end (improving.ts), and their best partner (the
teammate lift from teammates.ts at 0.5+, else the best record together over 5+ games). `storyline` turns the strongest one or two facts
into a sentence, adding the phone-owned parts the page loads: preseason jump picks (`usePredictions`) and a summer goal (`loadGoals`).
Opening night and a countdown at the top, "Share the preview" for the group chat. No odds (editors only).

Preseason reads (2026-12-15, asked: "more comprehensive preseason reads for everyone", "based on all available data", "written by hand",
"using power ranking data when none other is applicable"): `src/data/preview-reads.json`, a headline and a few paragraphs for everyone with
a party last summer or a game this season (`MIN_SEEN` 1; `MIN_PARTIES` 3 is now only the power-ranking pool), read with `previewRead(id)`.
Each covers last summer (record, parties, awards, longest streak), the film (points, true shooting, form going in and the trend, the NBA
comp, best at and work on from the scouting card, open against guarded points a shot), partners and head to heads from every result. Last
summer's nightly power rankings appear only for players with at most one filmed game (`seasonPreview.test.ts` checks that, the house
style and each read's record against last summer's cards). The page leads each card with the headline, then the paragraphs and the phone-owned
"This summer" line; the shared text uses the headlines. Rewrite them by hand when games are added (gather the numbers as in the rerun
recipe below), and set `writtenAt` and `filmedGames`. Poolean gets the file through `scripts/shared-stats.mjs` (`DATA`).

## Game night calendar (2026-11-28)

`src/lib/calendar.ts` (no imports, so vite.config.ts uses it too): `gameNights` (opening night and the editor's nights, `state.rsvps`, today
on) and `icsFor` (an iCalendar file: times in America/New_York with its VTIMEZONE block, 3 hours long, all-day when no time, a reminder
the afternoon before, no address on purpose). "Add to calendar" (`src/components/AddToCalendar.tsx`) on the off-season hub (opening night)
and the night preview card saves that night's file, with "Or subscribe to every game night" (`webcal://intel.poolean.net/nights.ics`).
The `nightsFeed` plugin in vite.config.ts writes `nights.ics` on every build from the live league data (one shared fetch with the link
preview picture, `fetchLeague`), empty if the data cannot be fetched; deploy.yml runs daily, so the feed is at most a day behind.
The reminder alert: the `game-alerts` function, version 7, `POST {reminder}` sends "Game night tomorrow" (or "Opening night is tomorrow
at 4 PM") once per night to every phone with alerts on (`push_sent` kind `reminder`, game_id `night-<date>`; `supabase/alerts.sql`), called
daily at 3:37 PM Eastern by `.github/workflows/night-reminder.yml`. `{reminder, dry: true, on: "YYYY-MM-DD"}` returns what would go out
and sends nothing (checked 2026-11-28). Push subscriptions have no player, so it goes to everyone, not just the people who have not answered.

## Game alerts, summaries, odds check, tagging

- Game alerts (web push): "Game alerts" on the Games home (`src/components/GameAlerts.tsx`, `src/lib/alerts.ts`) asks for permission on a
  tap and saves the phone's push address through `save_push_subscription` (phone-owned key, like Pick'em; `supabase/alerts.sql`). An
  iPhone gets them only from the Home Screen app. A trigger on `league_state` pings the `game-alerts` edge function (verify JWT off)
  when the set of live games changes; the function reads the league data itself and sends "Game on" and "Final" once per game
  (`push_sent`), so a stray call can only send what is true. Its signing key was made by the function and lives in `push_vapid` (only
  the service role can read it; it never passed through a session or the repo). Encryption and signing are plain WebCrypto in
  `supabase/functions/game-alerts/webpush.ts`, tested in `src/lib/webpush.test.ts`; `public/sw.js` shows the notification and opens its
  page. Turning alerts on sends one "You're set" notification. Headless browsers have no push service, so delivery to a real phone can
  only be checked on a phone; the server side was checked end to end against a test address (2026-11-25).
- Test games: a "Test game" switch on the live start screen (and "Make this a test game" during one) sets `game.test`. A test game sends
  no alerts, keeps Pick'em closed (`liveOpenForVotes`), shows a banner on both live screens, and is thrown away when it ends ("End test"
  on the editor's screen; the `live-score` function, version 7, discards it on `finish` and accepts `test: true` on `start`), so it never
  reaches the stats. "Game on" also waits a minute (`LIVE_DELAY_MS` in the game-alerts function) and goes only if the game is still live
  and not a test then, so a game started by mistake can be discarded first; "Final" goes at once.
- Game page kept short (2026-11-26): the score card holds the pre-game call and the summary lines; on the Shots tab only the replay is
  open, and Was that run real?, the Shot Log and Other Events fold (`Panel folded`, a `<details>`), which took the tab from about 10,000
  to 2,300 px on a phone.
- Game summary (`src/lib/gameSummary.ts`, `src/components/GameSummaryCard.tsx` on the game page, and two lines on the share picture):
  the final score, the winners' basket that moved the live odds most (not the one that ended it), the most Points added in the game
  (`pointsAdded(state, { only })`, filmed games), and a link to the best shareable play or the game.
- Odds tab on every game page (`src/components/OddsTimeline.tsx`, `src/lib/oddsTimeline.ts`): Team A's win chance after every basket (the
  live odds, from `backtestPick` or the saved pre-game call), pinned under the header, with every basket listed below it (who, the pass,
  the score, the move in win chance, the three biggest swings marked, a Watch link when the shot has a video time). A tap on
  a basket or the arrows on the chart mark it; scrolling does not change the selection (asked 2026-11-26).
  Live-scored games use their live baskets. It is not inside a Card: `Card` has `overflow-hidden`, which stops `position: sticky`.
- "Do the live odds mean what they say?" (`src/lib/calibration.ts`, `src/pages/leaderboard/CalibrationCard.tsx`, Models tab): the same
  moments as `liveReplay.test.ts`, grouped by how sure the odds were. On 2026-11-25 the 60-70% calls won 85% and the 80-90% calls 56%.
- Stat entry: a new shot's defender comes from the matchups list for that shooter at that moment when it names one, else the last
  shot's (`EventForm.tsx`); the contest level carries only with the same defenders. `src/pages/statentry/Untagged.tsx` lists shots with
  no defender and no contest, or a defender but no contest, with a jump to each.

## How even were the teams? (2026-11-28)

`src/lib/evenTeams.ts`, card `EvenTeamsCard` (`src/components/EvenTeams.tsx`) on the Stats page's Matchups tab (asked: not the Hall of
Fame). Every result on record (the old site's list, then this site's games after it), each with the pre-game call (`backtestPick`, earlier
nights only) and the final score when it agrees with who won and the game was not stopped early (two August 16 films log 7-18 and 0-6 for
the winners, so partly filmed). Views: most even and most lopsided on paper, upsets (biggest favourites first), closest finals and
blowouts; uneven matchups marked "2 on 3"; rows with a game open it. Every result counts whatever the filters, like records. On
2026-11-28: the favourite won 33 of 45 called games, the July 29 rematches (Adam and Ben, 95% against Michael, Ian and Zach) the biggest
upsets; after the newcomer fix the same day, 34 of 45, that game 68%, and the biggest upset August 10's (77%). August 16's 19-6 is the
biggest blowout. The selected view is marked with an outline and bold, not the filled accent
button, which failed contrast at small size in light mode.

## What an extra player is worth, strength of schedule (2026-11-28)

- `src/lib/extraPlayer.ts`: every result with one more player on a side, the bigger team's record (leaned on 50/50 by `LEAN` 4 games), and
  the head start for the short team that evens it in a race to `DEFAULT_TARGET` (the basket share that wins that often, then the head
  start nearest 50%). Shown on the Rules page as the "What an extra player is worth" idea and in the uneven-teams question's note
  (ruleIdeas.ts). On 2026-11-28: 11 of 17, a 3-point head start in a game to 21 (49% after). It also led to the read's sum fix above.
- `src/lib/schedule.ts`, card `ScheduleCard` (`src/components/Schedule.tsx`) on the Stats page's Matchups tab under How even were the
  teams?: over every result (8+), each player's teammates' and opponents' average power ranking and the record an average player
  (`AVERAGE_PCT` 50 in their place) would have had in the same games, with the read's power and team-size weights and `PREGAME_SHRINK`
  (history left out, since it would count each game's own result). Current rankings, so a look back. Toughest schedule first. On
  2026-11-28 (after the newcomer fix): Evan's was toughest (an average player 7-9, he went 12-4), Lukas's easiest (11-3); Zach's an
  average player would have gone 25-29, and he went 17-37. Ratings are the model's blended ones. Win impact (winImpact.ts, deep-dive card and Player page) already measures each player's own effect on winning, so this card sticks
  to the schedule.

## Game drama rating (2026-11-27)

`src/lib/drama.ts`, `src/components/Drama.tsx`: each finished game with 4+ baskets scored by the excitement index, the total of every
basket's swing in win chance from `oddsTimeline(game, ballRates(state))` (shown times 100: "Drama: 190"), plus the winner's lowest
chance (`comeback`, "came back from a 4% chance" at 30% or under), lead changes (2+) and `lateDoubt` (the winner at 60% or under in the
last quarter of the baskets). On the game page under the summary lines (with its rank), "Game of the night" on the night recap, and
"Most dramatic games" in the Hall of Fame. On 2026-11-27 the top game was July 29's comeback from 4%.

## Your night, graded (2026-11-27)

`src/lib/nightReport.ts`, `src/components/NightReport.tsx` (under At a glance on the Player page; "Your night" on your own page) and a
"Next up for you" step: a player's last filmed night. Graded against their own level only (asked 2026-11-27, so a newer or weaker
player is never marked down for it): their Points added a game that night against a bar (`barFor`): their form rating going in (`usual`),
or for a player below the league average a quarter of the way (`STEP`) up toward it, so matching a low usual is a C+ and a B means a small
step forward (asked the same day: purely personal grading could reinforce staying the same; above-average players keep their usual), in
units of how
much a night swings by chance (the parts' game noise together over the night's games, plus the rating's own uncertainty), turned into the
share of their own nights it would beat (`normalCdf`) and a grade (`GRADES`, A+ the top tenth down to D; no F). A first filmed night gets
no grade (nothing to compare with yet). Also their record and points
that night, the best play (as shooter or passer, with video) and one to fix (as shooter or who lost the ball), both in the film viewer
(`PlaysToWatch`), the form rating before and after the night, and a link when they played in the game of the night (drama.ts). The game
alerts carry no grade: a push subscription has no player attached. Every night (asked 2026-11-28): `nightReport(state, pid, date)` grades any filmed night, the card has a
night picker (`nightsOf`, newest first, "(last)" on the latest), and the night recap lists every player's grade for its night ("Night
grades", `nightGrades`, `src/components/NightGrades.tsx`: best grade first, first nights marked "first").
Half and half since 2026-11-28 (asked): the grade's score is the Points added side above plus the same done for Two-Way (tonight's
Two-Way a game against their own games before the night, leaned on the league average by `TWO_PRIOR` 8 games, the same small step up for
anyone below the league average, scaled by the pooled game-to-game swing), averaged and rescaled by how closely the two move together
(`rho` from every filmed player-game, `twoWayModel`), so the grades stay as spread out as before. The card and the night grades table show
both numbers with each usual. The drama ranking is kept per game and asked for one night where that is all a page needs
(`dramaRanking(state, date)`): working out every game's odds-with-the-ball cold took about 5 s, one night about 1.5 s.

## What if (2026-11-27)

`whatIfs` on `oddsTimeline` (`WhatIf`, `biggestWhatIfs`), the "What if" section on the game page's Odds tab (`WhatIfs` in
`src/components/OddsTimeline.tsx`): for each play, Team A's chance right after it as it happened and had it gone the other way, the
moment only (the rest of the game cannot be known). With the odds that know who had the ball (games with every play in order): a make
missing becomes the defense's ball, a miss going in the other team's ball after a score, a turnover undone the same team's ball, each
with this game's trips as they stood. Otherwise baskets only, and a missed basket leaves the score-only odds where they were. The five
biggest flips are listed (2+ points of win chance), with Watch links. `src/lib/whatIf.test.ts`.

## Season teams

`src/lib/seasonTeams.ts`, page `#/games/teams` (`src/pages/games/SeasonTeams.tsx`, a Games home button and in search). Shown to everyone
since 2026-11-26 (`SEASON_TEAMS_PUBLIC` in `src/lib/visibility.ts`; set it to false to hide every season-team surface from visitors again,
which `forVisitors` in App does by dropping `seasonTeamSets`). Visitors see the Games home button once a set exists. Teams that exist
only in the stats for a season (`state.seasonTeamSets`, the last open set is current; types `SeasonTeamSet`, `SeasonTeam`). Game nights
stay pickup. The editor names 2 to 6 teams with a captain each and runs a snake draft on the page (`onTheClock`, `draftPick`,
`undoPick`; saved after every pick, `drafting` until "Finish the draft"). The first round goes weakest captain first by power ranking
(`captainOrder`, `powerOf` in matchup.ts), since a captain is a free first pick; the board lists players by power ranking; each team
card shows its chance of beating the other teams from the pre-game model (`teamStrength`, near 50% when even). Captains for 2027:
Adam, Ben, Reilly and Phillip. Each night a member plays, they score game wins (a rivalry game, where each pickup team is all from one
season team and the two differ, counts double, `RIVALRY_WEIGHT`) plus their Wins added in filmed games, divided by the games they
played that night (so a long night is worth no more than a short one; changed 2026-11-26). Each night every team counts the
average of its best K players' nights, K the same for every team: the fewest any team had there, at least 2 (`MIN_COUNTED`); a team with fewer there gets a bench night (`bench`, the set's 25th
percentile player-night, `BENCH_PCT`) for each empty spot, so one star alone cannot stand in for a team (2026-11-26). Every night counts for every team: a team with nobody there gets a
bench night for every spot, so a lone weaker player is never worse than nobody coming (with 4 teams and about 6 a night, skipped
nights made that a real pull; 2026-11-26). A team's score is the average of all the set's nights. So roster size does not decide it and a weak extra player never hurts
(plain per-member averaging rewarded short rosters; changed 2026-11-26); turnout matters only as far as a team has nobody there. Trades and newcomers are kept in `set.moves` (`movePlayer`, dated from the page's "Moves take effect from" date; the
page lists every move for everyone, and the editor can undo the latest, `undoMove`), and `teamOn` gives the team a
player was on for each game's date, so nights stay with the team they were played for. Newcomers go to the team lowest in the standings,
ties to fewer players (`nextNewcomerTeam`, shown on the page with an "Add to" button). Teams count games from `from` to `to`; `startNewSeason` closes the open set (names it after the season) unless it starts on or
after the new date. The page shows standings, team of the night, rivalry games and each team's members. Also: a "Season team" chip on
the Player page's At a glance card (`src/components/TeamChip.tsx`), a rivalry badge on the game page, a "Rivalry game" quick-fill on the
live start screen (fills both pickup teams from two season teams), "Season team champions" in the Hall of Fame (`champions`) and the
player's team finish in Season Wrapped's awards slide. Finals night (`startFinals`, `finals`, a card at the top of the standings, hidden for now behind `FINALS_ON` in SeasonTeams.tsx
until the league decides on a championship, asked 2026-11-26): the
editor starts it, freezing the top four (two with fewer than four teams) as seeds; semifinals 1 against 4 and 2 against 3 are one game
each, the final is first to two (`FINAL_WINS`), all from rivalry games from that date, each going to the open series between its two
teams. "Call off finals" clears it (games stay). A finished set's champion (`champions`, Hall of Fame) is the finals winner when there is
one, else the top of the standings.

## Draft lottery night (2026-11-26)

`src/lib/draftLottery.ts`, card `src/pages/games/DraftLottery.tsx` at the top of the Season teams page while a set is drafting and no pick
is made. The editor draws the first round's order (even by default, one ball each, asked 2026-11-26; or weighted: the weakest captain by
power ranking holds n balls down to 1 for the strongest), each pick drawn without putting balls back (`crypto.getRandomValues`), with every team's exact odds per pick
(`pickOdds`, every order gone through). Saved as `set.lottery` (order, balls, `revealed`), then revealed on everyone's phone one pick at
a time, last pick first; phones refresh every 4 s meanwhile. The teams are only reordered on the last reveal (the snake follows
`set.teams` order), and until then the draft board is hidden and the `season-draft` function (version 2) refuses picks. "Draw again"
and "Call off the lottery" before the first reveal. The order sits in the public league data from the draw, so a curious friend could
read it early.

## Draft night rehearsed on several phones (2026-12-30)

`scripts/season-rehearsal.mjs` (after `npm run build`; give it a league data file, `public/test-data.json`) opens an editor and four captains side by
side against a made-up server that runs the real `season-draft` code: lottery, draft, trades. What it found, fixed the same day:
- An editor's change made as a captain picked, offered or answered was refused, and the page asked whose copy to throw away. `src/lib/draftMerge.ts`
  now keeps both: `useCloud` remembers the copy its edits started from (`base`), and when only the season teams changed elsewhere each side's
  changes are taken (three-way, by id). The editor is still asked when both changed the same thing or anything else moved.
- A captain's link on a phone new to the site showed the full-screen welcome over the draft; it gets the small bar now, like a film link.
- Phones follow a draft every 4 s (was 10), a refused pick refreshes the page, and a captain's open Season teams page looks for offers every 10 s
  (was a minute).
Awards, Play of the Year, fantasy and a bad night (restarts, a dead phone, a slow signal) are rehearsed in Poolean's repo.

## Trade offers between captains (2026-11-27)

Rules in `src/lib/seasonTrades.ts` (no imports: the `season-draft` function, version 3, runs a byte-for-byte copy,
`supabase/functions/season-draft/seasonTrades.ts`, checked by `seasonTrades.test.ts`); card `src/pages/games/Trades.tsx` under the
standings once the draft is done (current set only). A captain with their link (`savedCaptainLink`) offers up to `MAX_SIDE` (3) of
their players for up to 3 of another team's (captains stay; `MAX_OPEN` 4 open offers a team) through the function's `offer` action;
the asked captain uses `respond` (accept or decline), the offering one `withdraw`. An accepted trade waits for the editor: "Approve the
trade" re-checks it and moves the players with `movePlayer` dated today (so earlier nights stay with the old team), "Turn it down"
leaves everyone where they are. Saved in `set.offers`, shown to everyone with each status. The editor's captain links (`CaptainLinks`)
sit in the card after the draft, worded for trades.

## Stat questions in search (2026-11-27)

`src/lib/statAnswers.ts`, shown first in site search with a light bulb: single-game records ("most points in a game", "assist record",
from `recordBook`), career leaders ("who has the most 3s", "career rebounds"; box-score stats from filmed games), most wins and games
(every result, old site included), longest streaks (overall or a named player's), and a named player's best game, record and averages
("Ben's best game", "adam record", "evan average"). Plain word matching on stat words and player names; a question it does not
recognise gets no answer and search works as before. Each answer opens its game, player or the Hall of Fame.

## Film room (2026-11-27)

`src/lib/filmRoom.ts`, `src/components/FilmRoom.tsx`: plays to watch to learn and adjust, valued by Points added (`playValues` in
`epa.ts`, the same model and league rates as `pointsAdded`; a shot's value is what it left the trip worth less `ep`, a live-ball
turnover costs `ep`). Only plays with a video time are listed. A game page's "Film" tab (filmed games with video): for each team, what
worked and what did not (top and bottom by value, at most two of the same kind of play in a list), "Went in" / "Did not" (the kinds of
shot with the most and fewest points per shot, 3+ shots a kind and 0.3 apart: drives, moves, catch and shoot, held, heaves, open,
heavily contested, 2s, 3s) and "What hurt them" (the other team's best kind). The Player page's "Film" tab: their own best plays (as
shooter, or passer on a make) and plays to fix, stops and shots scored on them on defense, "How <name> got beaten" (`beatenBy`: every
shot where the shooter got past them, by shooter and how, with Watch all), their shot kinds (5+ a kind), and "Study an opponent" (both
directions, points per shot and the plays). Plays are plain sentences (`src/lib/playWords.ts`: "Zach hits a 3 off Ben's pass after getting past Ian.", "Ian blocks Ben's drive.",
"Zach misses a 3 wide open. It goes out of bounds."; no "good"/"no good" verdict, asked 2026-11-27) with
a small court showing the spot (`spot`, the shot's `shotLocation`).
Every play opens in the film room's own viewer (`FilmViewer`): from the play's short cut when one exists, else the recording, 4 s before
to 6 s after the logged moment (the end of its short cut; 3 s cut plays off, 2026-11-27), muted autoplay, 1x/0.5x/0.25x, Loop, previous/next and "Watch all" (a list back to back), "Send this
play" (`#/games/film/<game>.<play>`, `src/pages/games/FilmPlayPage.tsx`, share sheet or copied link) and notes. While open it stays pinned on
every screen size (asked 2026-11-27), just below the site header and the Player page's pinned tab row (`useStickyTop`), slimmed down while
pinned: the video at most 30% of the screen's height, a two-line caption, notes behind a "Notes" button. Notes (`src/lib/filmNotes.ts`, `supabase/filmNotes.sql`): up to 280 characters on a play, signed with
the phone's "Who are you?", owned by the phone (`add_film_note`, `delete_film_note`; 40 a day per phone; the play must exist in the league
data), shown to everyone, backed up nightly. "Film before you play" (`src/components/PregameFilm.tsx`, `scoutGame`) on both live screens
until the first basket: each player's go-to kind of shot (5+ shots, not 2s/3s/open/contested) with two of their makes of it to watch.

Close misses (asked 2026-12-09: "areas and clips to work should include close missed buckets"): Points added barely charges a missed
layup, so lists sorted by value were all turnovers. `isCloseMiss` (filmRoom.ts: a missed 2 within `CLOSE_RANGE` 30 of the basket, or a
missed dunk) keeps the costliest watchable one in every plays-to-fix list (`withCloseMiss`, game and player film), the night report adds
"Close one to finish" beside its one to fix (`closeMiss`), the takeaways have a "close shots" kind, and the scouting card's Work on gets
"Finishing close shots" (made, taken and missed, from the shot log at the same 30) once a player has `MIN_CLOSE_MISSES` (3) and finishes
below the league's pooled rate, in place of the rim line or the smallest gap; At a glance shows it as "And:" when it is not first. The
leaderboard's calibrated close band is narrower and left most players under 5 close shots, which is why it is not used here.

## Season awards voted by the players (2026-11-27)

`src/lib/awardVote.ts`, page `#/games/awards` (`src/pages/games/AwardVote.tsx`: `AwardsPage`, the Games home `AwardsCard`, an Explore
tile, search, a "Next up for you" step while voting is open, and "Voted by the players" in the Hall of Fame). The editor opens a ballot
(`state.awardBallots`, newest last: label, every award Poolean had (asked 2026-11-27), in reveal order `worst-duo` (Worst Duo),
`best-duo`, `teammate`, `mip-yoy`, `mip-season`, `clutch`, `dpoy`, `teams`, `best-player`, `mvp`. Kinds (`AwardDef.kind`): single;
`teams`, one ranking of players whose places come from `places` (instant runoff for place 1, that player taken off every ballot, again for
place 2...; 1 to 3 the first team, 4 to 6 the second, `teamsOf`); and `duo`, a ranking of pairs `pairId` ("a|b", ids sorted; tap two
players to rank a pair, `DuoBallot`), which `cast_award_vote` checks (two different candidates, neither the voter, sorted with
`collate "C"` to match JavaScript's sort, checked live in a rolled-back transaction 2026-11-27); what each rewards is
written once in `src/lib/awardText.ts`, shown on the ballot, the reveal and last season's results: MVP counts attendance, Best Player is
peak ability without it, asked 2026-11-27; candidates frozen at the start: players
with `MIN_GAMES` (5) games this season, at least 3). Ranked choice (asked 2026-11-27): each player ranks as many candidates as they like
per award from their own phone ("Who are you?"; tap in order, tap again to take out, `toggleRank`; saved after every tap), never
themselves, and can change it while voting is open. The winner is found by instant runoff (`runoff`: a majority of the ballots still
counting wins, else everyone tied for the fewest is knocked out and those ballots move to their next choice; a ballot with nobody left
stops counting; a tie it cannot break is shared). The reveal shows the final round's counts and "How the count went" (`roundsInWords`). The editor closes voting, then "Reveal <award>" one at a time, MVP last ("Hide the
last award again" undoes one; revealing always closes voting; "Reopen voting" only before the first reveal). Phones refresh every 4 s
while open or during a reveal (`revealing`, also in useCloud). Each revealed award shows the winner, the vote split
and what the numbers had (`numbersPick`, the award race leader for the same key; `verdict`). A secret ballot (`supabase/awards.sql`):
`award_votes` has row level security and no policies, so visitors cannot read it, even through the backup's anon key (not backed up);
`award_vote_counts` returns voters, ballots per award and every ranking of revealed awards only; `my_award_votes` this phone's own;
`cast_award_vote` (a `ranking` jsonb array: distinct candidates, not the voter) returns ok, closed, taken (another phone already votes as that player, or this phone already voted as someone else) or
no. Checked on 2026-11-27 inside a rolled-back transaction on live data: every rule held and nothing was left behind.

Last season's voted awards (`src/lib/pastAwards.ts`, `src/components/PastAwards.tsx`, under this season's vote on the Season awards page,
and in the Hall of Fame's "Voted by the players" board, which replaced the MVP-only board): Summer 2026 was voted in Adam's Poolean app,
where each ballot's top three scored 3/2/1 and a points tie went to attendance. Only the final points are here (`awards` in
`src/data/poolean-seasons.json`); the ballots are private in Poolean's `award_votes` (admin or the voter only), so they cannot be re-counted.
First and second team are one combined vote (places 1 to 3 and 4 to 6). The user chose to keep instant runoff for this site's own vote
(2026-11-27) even though Poolean moved to points. Clutch was corrected from Phillip to Zach on 2026-11-27 in both
`poolean-seasons.json` and `legacy-core.ts`: 7 to 7, and Poolean's re-tally (its docs/STATE.md, 2026-08-24) gave it to Zach on
attendance, 15 parties to 4, the winner announced.

## Title odds, draft room, props, milestones

- Title odds (`src/lib/titleOdds.ts`, a card at the top of the Season teams standings): each team's chance of finishing first, from
  4,000 seeded runs of the nights left. A team's level is its nights so far leaned on the league's average by 3 nights; each simulated
  night adds the night-to-night spread seen across all teams' nights. "Up/down since last night" reruns it without the latest night.
  Season length is `set.nights` (editor's "Nights planned this season", default `DEFAULT_NIGHTS` 12).
- Draft room (`src/lib/draftRoom.ts`, the `season-draft` edge function, verify JWT off): the editor's "Make captain links" gives each
  team a link `#/games/teams/<set>.<team>.<key>`; the league data keeps only each key's sha-256 (`set.captainKeys`), so the public data
  cannot be used to pick. A captain's phone saves its link (localStorage `seasonCaptainLink`); the board unlocks on that team's turn.
  The function checks the key and the turn, or a signed-in editor (its own token, checked against `admins`), and only places or takes
  back picks (`undo` is editor-only). With captain links on, the editor's own picks also go through it, so picks never collide. The snake
  is `src/lib/seasonDraft.ts`, a byte-for-byte copy in the function (`draftRoom.test.ts` checks). `src/lib/draft.ts` is something else
  (the pickup-team draft helper). Pages poll every 6 to 10 s while a set is drafting, and a pick asks for a refresh at once
  (`poolean:refresh` event in useCloud). `set.lastPickAt` drives the pick clock. Refusals checked live 2026-11-26; a real pick has not been
  run against live data (it would write to it).
- Points lines (`src/lib/props.ts`, `src/pages/games/Props.tsx`): over or under each player's points in a live game, on both live screens
  under "Who wins this one?", until the first basket. Picks are phone-owned like Pick'em (`prop_picks`, `cast_prop_pick` in
  `supabase/props.sql`), which refuses a pick on yourself, on a test game, or once the game has a basket. A line is points per point of
  target over earlier games, leaned on the league's rate by 3 games, times the game's target, rounded down to a half; standings (in the
  Pick'em card) score against the line worked out again from the data, never the line a phone sent. Backed up nightly with the rest.
- Player props and live bets (asked 2026-11-30, "add player props and live bets with a leaderboard"; `src/lib/bets.ts`,
  `src/pages/games/Bets.tsx`, `supabase/bets.sql`): on both live screens under the points lines, until the first basket, each player's
  3s line (made 3s per point of target, leaned on the league by `PRIOR_GAMES` 3, floor plus a half, `threeLines`) and "Who scores first?"
  (right pays `STAKE` 50 times the other players in the game, wrong costs 50); and for the whole live game, "Live bet: who wins from
  here?" at the live odds after each basket (`liveChances`: score-only odds and the pre-game read, the live baskets in tap-time order,
  `basketsInOrder`), one bet per phone per basket count, changeable until the next basket: right pays 100 x the other side's chance,
  wrong costs 100 x your side's, so a fair bettor breaks even. Saved through `cast_bet` only (table `bets`, phone-owned like Pick'em),
  which reads the league data: a live, non-test game, props only before the first basket and never on yourself, a first-basket pick in
  the game, and a live bet's basket count equal to the game's at that moment, so a bet cannot follow a basket already in. Checked on
  2026-11-30 in a rolled-back transaction with a pretend live game (every rule held, nothing left). The Betting board (`bettingBoard`,
  `BettingBoard`, in the Pick'em card, replacing the points-lines standings) adds every settled points line (±50, from `prop_picks`), 3s
  line (±50), first basket and live bet on finished games, all scored from the league data, never a price a phone sent; italics under 5
  bets. Backed up nightly with the rest.
- Milestones (`src/lib/milestones.ts`, `src/components/Milestones.tsx` on the Player page's History tab): career points, 3s, assists,
  wins and games, win streaks, first 10/15-point and 5-assist games, each dated to its game, plus "Next up". Results come from the old
  site's list up to its last date, then this site's games; points, 3s and assists from this site's games. The `game-alerts` function
  (version 6) adds up to two milestones from the game to its "Final" alert, using a byte-for-byte copy of the file and
  `old-results.json` (`node scripts/old-results.mjs` after the old results change; `milestones.test.ts` checks both).

## Play-by-play, guard plan, NBA comparisons, Play of the Year, goals, close-game alerts (2026-11-26)

- Play-by-play (`src/lib/playByPlay.ts`): a line under the score on the game video for every logged shot and steal with a video time
  ("Zach hits a 3 off Ben's pass.", worded by `src/lib/playWords.ts`, shared with the film room), shown `SHOW` 4 s from its moment; same switch as the score ("Score and play-by-play on
  the video").
- Who should guard whom (`src/lib/guardPlan.ts`, `src/components/GuardPlan.tsx`, both live screens until the first basket): for each
  team, the assignment that saves the most points, from "Who stops whom" pairs (leaning toward zero by `LEAN` 6 shots; pairs that never
  met use the defender's overall rate at half weight), weighted by each shooter's shots a game, every ordering tried. Only shown when at
  least one pair has 4+ shots. A suggestion; sets nothing.
- Plays like (`src/lib/nbaComps.ts`): eight traits measured against the league (spreads, clipped), matched to hand-described NBA
  players by angle, no two players sharing one unless that leaves a player under `WEAK` 0.3 (then nothing shows). Needs 3 games and 15
  shots. Since 2026-12-14 the NBA side is real stats, not a hand list (asked: "more accurate nba profiles not necessarily based on good
  players", then "could you do it off of stats?"): `scripts/nba-profiles.mjs` reads Basketball Reference's advanced, per-100 and shooting
  tables (one page every 4 s, cached in `.nba-cache`, ignored) and writes `src/data/nba-profiles.json`: each trait against the same season's
  league (seasons of 1,000+ minutes), averaged by minutes. Current players only since 2027-01-02 (asked: "make nba players current players"):
  the 230 who have played in 2026-27 with 2,500+ such minutes over the last three full seasons, and only those seasons count. Traits: points per 100, assist %, rebound %, steal % + block % + DBPM, 3-point attempt share, share of shots within 3 feet, true
  shooting, unassisted share of makes. The line names two shared strengths, else a strength and a limit (`SAY_LOW`). On live data then:
  Ben Shai Gilgeous-Alexander, Adam Donte DiVincenzo, Evan Zion Williamson, Reilly Brandin Podziemski, Zach Kelly Oubre Jr., Alex Santi Aldama,
  Ian Terance Mann. Each new NBA season raise `NOW` and rerun it, then check the "Plays like" lines in `preview-reads.json`, which are written by hand. On the At a glance card ("Plays like: ...") and the trading card.
- Play of the Year (`src/lib/playOfYear.ts`, page `#/games/poty`, `src/pages/games/PlayOfYear.tsx`, a Games home button, a home card
  while a round is open or for 3 weeks after the final, search, Hall of Fame): the editor starts a bracket of the 16 (or 8) best
  shareable plays by `bestClips` order (never rough, never stills), saved in `state.playOfYear` (seeds frozen). Live by default (it
  will likely be done together at a party): one matchup at a time in bracket order, the editor opens it (`openMatch`), phones vote and
  see how many votes are in, and "Close voting and show the winner" reveals the split to the room (`closed`; "Reopen the last
  matchup" undoes a mistaken close). Phones refresh every 4 s while a live vote is going (`liveVoting`: a matchup open, or one opened
  or closed in the last two hours, `lastAt`), votes every 3 s. The other mode, over days, opens a round every 3 days from `startAt`
  and shows counts once a phone has voted. Votes: `poty_votes`, one per phone per match, only through `cast_poty_vote`
  (`supabase/poty.sql`), which checks the newest bracket, the seed, and the open matchup (live) or the open round (over days). More
  votes wins; a tie goes to the higher seed; votes for a play not in the match are ignored.
- Summer goals (`src/lib/goals.ts`, `src/components/SummerGoals.tsx` under At a glance): up to five goals a season (`MAX_GOALS` in goalDefs.ts; two until 2026-12-15, asked "Allow more than two season goal"; the editor adds a row at a time), set from the player's
  own phone ("Who are you?" is that player); `season_goals`, only through `save_season_goal` (`supabase/goals.sql`); the first phone
  to set a player's goal owns that player's goals for the season. Progress from that calendar year's games; averages and percentages
  need `min` games or shots to count as done. Hidden for other players when none are set.
- Close-game alerts: the `league_state` trigger also pings `game-alerts` (version 6) with `{close}` when a live game's baskets grow;
  one "close game" alert per game when the leader is within 2 of the other team and within 2 of `liveTarget` (`push_sent` kind
  `close`). Never for test games. Checked live with a call (sends nothing with no live game); delivery to a phone not yet seen.
- Backups also save `poty_votes` and `season_goals`.

## This season against last (2026-11-28)

`src/lib/yearOverYear.ts`, card `src/components/YearOverYear.tsx` on the Player page's Overview under the form chart. Shows only once a
season has been closed with `startNewSeason` (needs `currentSeasonStartedAt` and a `seasonHistory` entry; last season runs from that entry's
`startedAt`). Each season's first n filmed games, n as many as both have: Two-Way, Points added, points, assists, rebounds, steals and
blocks, turnovers a game and effective shooting, plus the record over the first as many games as both have (every game). On 2026-11-28
there is one season, so it is hidden; `yearOverYear.test.ts` splits live data at 2026-08-10 to check it.

## Award race and projected finish (2026-11-28)

The Season award race card (`src/pages/games/AwardRace.tsx`, `awardRace` in `src/lib/awardRace.ts`) shows the MVP race, with the other awards behind "N more awards" since 2026-12-28 (asked): MVP race,
Best player, First and second team (`teams`: the six best by two-way per game, 1 to 3 and 4 to 6, like the vote), Defender, Clutch, Most
improved, Most improved since last season (`mip-yoy`: two-way per game against the previous season in `seasonHistory`, 3+ box scores in
each; only once a season has been closed), Teammate (how much better teammates play with them than without, the average of each
teammate's lift from teammates.ts over the season's games, 2+ teammates measured), Best duo and Worst Duo. Races with fewer than 3 in them
still hide (`MIN_FIELD`). The old "Projected season" card (Projections.tsx) is gone: its parts sit inside the award race card as an
editor-only "Projected finish" under MVP, Best player and Defender (the user kept odds editors-only, 2026-11-28; visitors see the race with
no chances), plus the next points milestones at the bottom. "Chance to lead it at the end" is `src/lib/awardOdds.ts`: 4,000 seeded runs of
the nights left (planned: the open season-team set's `nights`, else `DEFAULT_NIGHTS` 12; between seasons, "had it run" `AFTER` 6 more
nights): each player comes at their attendance so far (leaned on the league's by `LEAN_NIGHTS` 2), plays their usual games a night, each
filmed at this season's share, and a filmed game adds a two-way line and a defensive score from their level (leaned on the league by `LEAN`
4 games, drawn once per run with its uncertainty) plus the pooled game-to-game spread, under awardRace.ts's eligibility. "Projected vote"
(MVP and Defender) is `projectSeason`'s sample ballots (projections.ts). `awardOdds.test.ts`: no nights left gives the leader 100%, chances
add to 1.

## Dream matchup (2026-11-28)

`src/lib/dreamMatchup.ts`, page `#/games/dream/<a,b>.<c,d>` (`src/pages/games/DreamMatchupPage.tsx`; teams split by a dot since ids have
hyphens; an Explore tile and in search; no address starts from the last game's teams). Anyone on either team (A/B toggles per player).
The chance is the live odds at the tip (`winProbabilityWithBall` at 0-0, the pre-game read at `PREGAME_WEIGHT_LIVE`, `DEFAULT_TARGET`),
with the read's own factors listed. One game is played out trip by trip with a seeded draw (mulberry32 on the matchup and the "Play it
again" count, so a link shows everyone the same game): each team's trip rate from `gapFor` (exported from liveBall.ts) so the simulated
games win as often as the chance says (`dreamMatchup.test.ts` checks 600 games against it), a 2 or 3 at the league's mix, the scorer by
each player's made 2s or 3s a filmed game and the passer by the league's assisted share and each teammate's assists a game, all leaned on
the league average by `LEAN` 3 games. Shows the final, lead changes, the last lead-taking baskets, both box scores and a share text.
More accurate (2026-12-16, asked "how can we make odds and dream matchups more accurate", "do all"): the chance has a range, the middle
80% of the read from its fitted weights' uncertainty (`readInterval` in matchup.ts, the inverse of the fit's curvature with its L2 pull)
run through the same live odds. Teammate fit (`pairFit`, both ways for every pair) can move the read on the log-odds scale through
`winChanceWith`, but only once `fitCheck` (each filmed game called again with the fit from earlier nights only) beats the read alone over
`FIT_READY` (20) games; until then the page says how far it would lean. On 2026-12-16 it could call 1 game, so it is off. The box score
adds shots made and taken, offensive rebounds and turnovers: a trip's outcome is drawn first (so the chance is untouched), then kept-alive
misses at the league's offensive rebound rate, and an empty trip ends in a turnover (36%) or a miss by each player's own misses a game and
mix of 3s, out of bounds at the league's rate for its kind (21% of 2s, 44% of 3s), all from `endings` and `profiles`.

## Voice scoring (2026-11-28)

"Say the basket" on both live screens (`src/components/VoiceScore.tsx`, under the team columns; hidden where the browser has no speech
recognition): one tap listens, "Zach three" or "two for Ben" becomes the basket after a 2.5 s countdown with Add and Cancel, through the
same `add(pid, points)` as the swipes (the editor's `addLiveScore`, friends' queued `sendBasket`). `src/lib/voiceScore.ts` (`parseCall`)
matches only the players in the game, forgives misheard names (one letter off from 4 letters, two from 6, so "Riley" finds Reilly), needs
the letter when two share a first name ("Logan W", "Logan double you"; "Logan two" asks "Which Logan?"), reads points from the words that
are not names (homophones "to", "tree", "won"; "from deep", "free throw"), and hears a passer after "off" but does not save it (live scoring
keeps baskets only). Headless Chromium has its own `SpeechRecognition`, so a test stub must replace both it and the webkit name. Not yet
tried on a real phone at the pool.

## Announcer mode and the story picture (2026-11-26)

- Announcer (`src/components/Announcer.tsx`, wording in `src/lib/announcer.ts`): an "Announcer" button on both live screens (above the
  editor's board, so it still calls the final after the game stops being live). The phone's own voice (speechSynthesis) calls each new
  basket and the score ("Zach, three. Team A leads 9 to 7."), "Game point, Team A" when a two would end it, a basket taken back, and the
  end once. Off on every visit (phones only allow speech a tap started; the tap says "Announcer on"); keeps the screen awake while on
  (Wake Lock). Speech errors are swallowed so they cannot break the live screen.
- Story picture (`drawNightStory` in `src/lib/shareCard.ts`, "Story picture" on the night recap; it and every other share picture say Poolean and poolean.net since 2026-12-16, asked, like the videos): 1080x1920 for Instagram stories, with
  everything kept out of the top and bottom 250 px Instagram covers. It shows the play of the night's still across the top (only
  drawable on the live site, where the bucket's CORS allows it), the player of the night (MVP with a box score, else the top scorer),
  every result and the address. Shared as a file, else downloaded.

## Does the weather change the game? (2026-11-26)

`src/lib/weatherGame.ts`, card `src/components/WeatherCard.tsx` on the Leaderboard's Trends tab. Each filmed game gets the weather of its
hour (`startedAt` for live-scored games, else the night's 5 to 9 PM average; past recordings have no start time) from
`src/data/night-weather.json`, which `scripts/night-weather.mjs` fills from Open-Meteo (archive after about five days, the forecast
service's recent past before that, refetched from the archive later) and `.github/workflows/night-weather.yml` commits every morning.
The archive host is blocked in cloud sessions, so run the workflow from the Actions tab rather than the script here. Games split at the
median temperature (warmer against cooler) and at half cloud cover (sunnier against cloudier): field goal percentage, points per shot,
share of 3s; a gap counts only past twice its standard error with 2+ nights a side. Players at 10+ shots each side, leaned toward no
difference by 20 shots. It shows from `MIN_NIGHTS` (6) filmed nights. On 2026-11-26 only 3
nights were filmed (the old site's results have no scores), so it says nothing yet. `src/lib/heat.ts` is unrelated (heat-map cell tints).

## Live win probability

`src/lib/live.ts`: an exact race to the target (win by 2) from the pre-game read (`predictRealMatchup`, fitted on the old site's 60 results:
power rankings, extra player, history together and against) and the baskets so far (the read counts as 20 baskets, `PRIOR_SCORES`). The live
odds start from the full read (`PREGAME_WEIGHT_LIVE` 1; 0.7 until 2026-11-28, see below).
Team strength in the read is the sum of power rankings scaled by the average team size (`realMatchupFeatures` in matchup.ts, since
2026-11-28): the old team average made a lower-ranked third player look like he weakened his team, so the bigger team in 16 called uneven
games was expected to win 5 and won 11. Called from earlier games only, the sum took log loss from 0.656 to 0.575 over all 45 calls (uneven
0.995 to 0.789) and is identical for even teams.
Newcomers rated from their results (same day, asked): `blendPct` in matchup.ts leans each player's ranking toward the percentile their own
record implies (50 plus 100 times the shrunk win edge), the record counting as `BLEND_NIGHTS` (3) ranked nights once it has a few games
(times games / (games + 3)); in the backtest only from earlier games, in the current model from every result. Log loss 0.575 to 0.476
(first half of the season 0.639 to 0.443, second half 0.515 to 0.509). Michael went from 0 to 39, Lukas 8 to 36, Ian 21 to 36; regulars
move a point or two. With that the read was too cautious, so `PREGAME_SHRINK` went from 0.7 to 1 (0.446; the second half best at 1.0) and
the live weight to 1 (sweep 0.407 at 1.0, 0.464 at 0.7; values above 1 only look better because of the 1% clamp in the check). The bigger
team in called uneven games is now expected to win 10.8 of 16 (it won 11), and the 80%+ calls won 97 to 98%. `powerOf` and anything shown
as a power ranking keep the room's own ranking (`lookups.rankPctOf`); the model and strength of schedule use the blended one (`pctOf`).
Next season (asked 2026-11-29: no power rankings after summer 2026; change nothing until then): `setSeasonStart` (called in App with
`currentSeasonStartedAt`) turns on `ratingsFromResults()` once a season is started after the last ranked night. Then each player's rating is
`seasonRating(prior, this season's record)`: last year's rating (`priorOf`, the ranking blended with last year's record) counting as
`PRIOR_GAMES` (6) games, plus that season's raw win share; no games yet keeps last year's, no history at all is `UNKNOWN_PLAYER_PCT`.
Backtest calls for next season's games use only earlier games of it. `powerOf` (captain order, draft board, weighted lottery) and the
balancer's estimates (`computePooleanReputation` in balance.ts) switch to the rating then, and the wording follows ("rating" for "power
ranking"; the off-season home's link to Adam's app drops "party power rankings"). `src/lib/nextSeason.test.ts` runs a pretend next
season on live data. PRIOR_GAMES is untested on real data (there is none yet): `priorGamesCheck` (oddsScore.ts, 2026-12-16) sweeps `PRIOR_SWEEP` (2 to 12) over next season's called games once there are `MIN_SEASON_CALLS` (10), shown on the Models tab's How good were the odds? card, and `src/lib/priorGames.test.ts` fails with live data when another setting beats it by 0.01.
The classic layer's copy of the model (legacy-core.ts) was removed: its `getRealMatchupModel`, `predictRealMatchup` and
`computeRealMatchupTrackRecord` hand off to matchup.ts. The notes below are from before these changes. At 0-0 the live odds equal that, so every result on record tests it.
Checked 2026-11-24 on all 44 games with a pre-game call (35 unfilmed results at their opening moment, 9 filmed games at every moment,
each game counted once, calls from earlier nights only): 0.7 is best (log loss 0.582; 0.5 gave 0.591, the full read 0.611), flat from 0.6
to 0.8. The 9 filmed games alone pointed to 0.5 or less, but they come mostly from the read's two worst nights. Over all its calls the read
is right 73% of the time, better late in the season (78%) than early (68%), and too sure at the top (its 80%+ calls won 67%). A team-specific
point mix and moving the odds by points did not help. Replays use the odds with the ball (asked 2026-11-27): `src/lib/liveBall.ts` keeps the pre-game read at `PREGAME_WEIGHT_LIVE` and learning
from the game, but races by trips with the ball (each team's trip scoring rate set by the read's gap, then moved by this game's trips,
leaning on the read by `PRIOR_TRIPS` 50). `oddsTimeline(game, ballRates(state))` uses it for any game with every play in order (shots,
live-ball turnovers, free throws all with video times), so the Odds tab (says so in its header), the score on the game video and the game
summary's biggest basket (`swingOf`, now read off the same timeline) agree; other games fall back to the score-only odds. Checked against
who won at every play of the 6 complete games: log loss 0.438 against 0.451 (0.442 against 0.450 at baskets alone), better in 5 of 6,
PRIOR_TRIPS 25 to 100 all better; `src/lib/liveBall.test.ts` reruns it with live data and says what to do when it fails. Live
screens: the "Missed" and "Turnover" buttons per team were cut on 2026-12-28 (asked: "Just cut missed and turnover", too much for people
scoring live for the first time; do not re-pitch them, or tapping the passer, for live scoring), so live games use the score-only odds.
What they saved still works for a phone on an older page. As built (2026-12-16, asked "do all" of the odds ideas): they saved
trips that ended with nothing (`game.liveEmpty`, type `EmptyTrip`; friends' go to `scorekeeperEmpty` through the `live-score` function,
version 8, action `empty`, folded in at finish, and its undo takes back the newer of the last basket and the last empty trip). Once a game
has one, `liveOdds` (`src/lib/liveTrips.ts`, baskets and empty trips in tap order, rates from `setLiveRatesFrom` in App) uses the odds with
the ball; before that, the score-only odds. A game where only some empty trips are tapped makes each team look more efficient than it was,
so the with-ball live odds are only as good as the tapping.
`src/lib/liveReplay.test.ts` reruns the combined check with live data and fails if
the full read or 50/50 ever does better: then sweep the weight again with all games. The pre-game model itself is compared with
`npm run compare-models` and should not change until about 100 games.

## RSVP replies

Players answer "I'm in" or "Can't make it" for opening night themselves on the off-season home (`src/lib/rsvpReplies.ts`). Replies live
in `rsvp_replies`, written only through `save_rsvp` with the same phone-owned key as Pick'em (`supabase/rsvp.sql`), never in the league
data. The home page shows the editor's list with each player's own reply on top (`whoIsComing`); Set Up Tonight shows the phone yeses
with "Add them", so team balancing and the night preview, which read the editor's list, pick them up. A test reply made from a browser
owns that player's row: delete it after testing, or the real player cannot answer.

## Backups

`.github/workflows/backup.yml` saves the league data row, Pick'em votes, preseason predictions and RSVP replies every night as a run artifact kept 30
days (Actions tab, "Back up league data", a run, Artifacts). It fails if the league data has fewer than 5 games or players. Private labels
are not in it (editor-only). Restoring: `docs/restore.md` has the steps
(ask the user first). `scripts/restore-backup.mjs` turns a backup folder into one SQL transaction (snapshot first, nothing deleted, stops if a
count is wrong) and `scripts/restore-rehearsal.mjs` practices it on a throwaway local Postgres; rehearsed 2026-12-24 on that night's backup,
which found bets and fantasy rosters could not be put back without `owner_hash` (saved since). The nightly workflow runs the
rehearsal on each copy after saving it (asked 2026-12-28), so a copy that cannot be put back turns the run red. Not in a backup: private labels, award
ballots, alert phones, the editor's sign-in, and the videos in the bucket.
Second copy of the recordings (2026-12-24, asked): the private repository `Belliott11/pool-league-videos` copies every recording the league
data points at (`masterVideos`, `videoUrl`) into its "recordings" release at 07:23 UTC, checks each against the bucket's ETag, and checks
the older copies' SHA-256; it never deletes one, and fails when an original or a copy is missing. Clips are not in it (they are remade).

## Environment

- `.mcp.json` adds four MCP servers: Playwright (`scripts/playwright-mcp.sh`) for driving pages, including the live site; Chrome
  DevTools (`scripts/chrome-devtools-mcp.sh`, version 1.12.0, no usage statistics or CrUX lookups sent to Google) for performance
  traces, network and console inspection and Lighthouse audits; and Context7 (`https://mcp.context7.com/mcp`) for current docs of the
  libraries used (React 19, Tailwind v4, Vite 8). And Poolean (`https://poolean.net/mcp`, Adam's Worker in `AdamMirmina/poolean`, `web/src/bridge.ts`):
  read-only league data, with the tools `list_players`, `list_games`, `get_game`, `player_games` and `intel_live_game`. It reads this
  site's `public/cloud-config.json`, the `league_state` row (`games[].liveInProgress`) and the `live-score` actions (start, add, undo,
  finish, review), so renaming any of those breaks it; `src/lib/pooleanBridge.test.ts` fails first.
- Cloud sessions should use the "pool-league-next" environment: it allows the live site, Supabase, the R2 video host, the weather API, Context7 and poolean.net,
  and runs `npm ci` on start.

## Adam's older games

The 50 games on Adam's old site that are not among this site's own games (summer 2026, July 5 to August 16) are already in
`src/data/poolean-seasons.json` (`src/lib/real.ts`): results only, used for old-site records, head-to-heads and the Hall of Fame. Never
import them into `league_state`, which would count them twice. There is no video and no usable recording for them, so no scores, shots or
other stats can ever be added: do not suggest filming, stat entry or clip work for them.

## Streamlined (2026-11-28)

Asked to remove redundancies: one Win chance added card (every play, with Clutch squared as a view; the baskets-only view left "What
decided games"; since 2026-11-28 the written reads' metric and the head-to-head tale of the tape use the every-play model per game too,
`FORMULA_VERSION` 4, the two written reads that quoted it updated, Evan +26 to +34 and Viraj -28 to -24; `winProbAdded` is left only as
the Player page's fallback for a player with no play-by-play games), one fatigue card, and shared
helpers instead of copies: `signed` in `src/lib/format.ts`, `filmedGames`/`isFilmed` in `src/lib/filmed.ts`, `shareFile`/`shareVideo` in
`src/lib/shareFile.ts`, `VIDEO_HOST` from `src/lib/clipShare.ts`. `pointsAdded(state, { only })` keeps each game's answer per copy of the
league data (many cards ask for the same game). Second pass the same day: the off-season home's "Predicted players to watch" tally moved
into the "Who makes a jump?" card ("What the group picked"; once the season starts the predictions card's "Picked to make a jump" covers
it); on opening night the predictions card no longer shows in both the hub and the sidebar (the sidebar's waits for `!showHub`); and the
Player page leaves out the classic "Teammate Synergy (With/Without)" (`PLAYER_DROP` in panelGroups.ts), which "Who makes <name> better"
replaces. Before adding a card, check the Leaderboard and Player tabs for one that already answers
the question.

## Folded panels (2026-11-29)

Asked to shorten and fold panels together. Stats Overview: the full stat table and the Two-Way ranking are two views of one block (a flat
`PanelGroup` titled Rankings, so Jump to a panel still reaches either). The four-view player-value block was split by topic on 2026-11-29 (see Stats page grouped by topic). Stats Matchups: How even were the teams? and Strength of
schedule are two views. Classic panel groups on the Stats page fold (`frame="details"` in `LegacyPanels`) whenever a section has more than
one, and stay open when alone (the Defense tab), as on the Player page; jumping opens a folded group (jump.ts). Player page: the night report
folds on everyone else's page with the grade on its folded line (open on your own), and Overview's Points added and Form rating are two
views. On a phone: Stats Overview 6,150 to 3,581 px, Matchups 5,963 to 2,052, History 7,196 to 1,434, Trends 6,730 to 2,557, Shooting 5,440 to 2,348; every
Player tab about 430 px shorter. axe clean in both themes on the changed pages.

## Stats page grouped by topic (2026-11-29)

Asked: group panels logically and do not favour the newest metrics. The Stats page's tabs are Overview, Shooting, Passing, Defense,
Rebounding, Winning, Matchups, Trends, History (and Models for editors), each answering one question; group homes are in
`src/lib/panelGroups.ts` (turnovers moved to Passing, rebounding and second chances to Rebounding, close games to Winning; the old
Situational tab is gone) and the tab list in `TABS` (`src/pages/Leaderboard.tsx`). In every tab the classic panels come first and the newer
cards follow on the same topic: Is a 3 worth it? after shot mix; Shots set up and turnover cost (`PassingInsightCard`) in Passing; Points
added, Win chance added and What decided games (`DecidedCard`) in Winning after close games; How even and Strength of schedule in Matchups;
Form rating and Who's improving (two views), Do players tire?, weather and rule changes in Trends. Overview is League at a glance, the
Leaderboard, Rankings with the full stat table first and the Two-Way ranking second, then Advanced reads. A new card goes in the tab for its
topic, after the classic panels there, never at the top of Overview. The Player page follows the same rule: tabs Overview, Shooting,
Passing, Defense, Winning, Matchups, History, Film; Overview is the read, clips, compare, the classic overview panels and the scouting card,
then This season against last; Winning holds Points added and What decided their games (`PlayerInsight`); the form chart sits in History
with milestones and Early or late?; in Shooting, Defense, Passing and Matchups the classic panels come before Is a 3 worth it?, Beat rate
and Who stops whom, live-ball turnovers and Who makes you better. The table's season-leader cells are bold on a green tint (green text
failed contrast once the table led Overview). Poolean's ported screens follow the same grouping.

## A friend's notes: leaderboard and less text (2026-11-29)

- Leaderboard (`src/lib/rankBoard.ts`, card `RankBoardCard` in `src/components/RankBoard.tsx`, first on the Stats Overview): a Season
  picker (each summer a year, from the old site's results and this site's games, plus All time) and a "Ranked by" picker (games won, win
  rate, games, points a game, points, shots, shooting %, 3s, 3-point %, assists, rebounds, steals and blocks, Two-Way a game). Wins, win
  rate and games count every result; the rest come from filmed games. Rates need a minimum (`STATS[].min`: 5 games for win rate, 3 filmed
  games, 20 shots, 10 3s taken); anyone short is listed in a fold under the ranking. Every stat follows the Filters menu since 2026-12-10 (asked: "the leaderboard should change with filters"): uneven games only when included, old-site results too, and each player's outlier games left out when outliers are off (`countsForPlayer`). The phone
  remembers the last pick (localStorage `pooleanRankBoard`). Since 2026-12-10 (asked: "more comprehensive... better stats and more
  advanced ones") 30 stats in groups (`STAT_GROUPS`: Winning, Scoring, Passing, Rebounding, Defense, Advanced), adding effective and true
  shooting, 2-point %, share of shots that are 3s, assists per turnover, fewest turnovers, offensive rebounds, steals, blocks, stops (no
  stop after getting beat), fewest points allowed a shot guarded (`low` sorts ascending), Two-Way's offense and defense halves, and the
  models Points added a game, Win chance added and Clutch squared (`filtered`: these follow the Filters menu like their own cards, over
  the season's games only). `formatStat` and `boardNote` are shared with Poolean's card. Free throw % was left out: no free throws are logged. Per game since 2026-12-14 (asked: "leaderboard stats should be almost completely per game"): only games won and games played stay totals; shots, 3s made, points over average, win chance added and clutch squared are a game's worth (3+ filmed games), and the Points total is gone (a saved pick of it opens Points a game). Points over average (asked 2026-12-13, "a number for points against true shooting"; `ptsOver`, Scoring): points less the
  same shots (free throws at 0.44) at the league's points a shot over the same games and filters, which is 2 x shots x (true shooting
  less the league's). On 2026-12-13, even games: Evan +7.6, Ben +5.2, Lukas +4.7 ... Zach -5.4, Alex -6.8.
- Less text: `Hint` (src/components/Hint.tsx) now shows two lines of any note, plain or with links and numbers, with "More" only when it is
  really cut off (it measures), and 38 visitor-facing explanation paragraphs over 160 characters became Hints (card intros and footnotes
  on the Stats, Player, Games, Season teams, Awards, Dream matchup and head-to-head pages). Editor-only status lines were left as they are.
  Write new card explanations as a `Hint`, and keep the first sentence the one that matters.

## Turnovers are live-ball only (2026-12-18)

Asked "take them out but have misses out of bounds to stats": a missed shot ruled out of bounds (a turnover event with `missEventId`) is a
miss, not a turnover, everywhere: Two-Way, box scores, the Stats page's turnover stats, fantasy, headlines, by-format and game-flow counts,
the classic layer's counts (legacy-core `recomputeDerivedStats` sets `tov` without them; `liveBallTov` already did). Stored box scores in the
league data still hold the old `tov`, so the TS engine recounts from the events on read (`turnoversOf`/`withTov` in stats.ts, used by
`computeLeaderboard`, `computeRateSummaryForGames` and `getGameStats`); nothing was rewritten in `league_state`. The misses are their own
stat: `outOfBoundsMisses` (stats.ts) and the Leaderboard's "Fewest misses out of bounds a game" (`oobpg`, Scoring). The game page lists them
as "Missed out of bounds". On 2026-12-18, 76 of 189 turnover events were such misses; Two-Way went up for everyone, the top six kept their
order (Ben 6.1 to 6.4, Evan 5.2 to 5.8), and Viraj (-3.5) is now last instead of Alex. The hand-written headlines and their tones were
updated to match.

## How the ball gets lost (2026-12-18)

Asked "6" of six pitched ideas. `src/lib/turnoverKinds.ts`, card `TurnoverKindsCard` (`src/components/TurnoverKinds.tsx`) on the Stats page's
Passing tab after Shots set up and turnover cost, and on the Player page's Passing tab (it replaced the small "Live-ball turnovers" panel,
`LiveTovPanel.tsx`, removed). Every live-ball turnover (`playValues` turnovers) by its stat-entry kind (`turnoverType`): share, how often it
was a steal, and points off it (`pointsOff`: the next logged play by video time; the other team's shot counts its points, their turnover
0, anything else unknown). A player's turnovers a game against the league middle, their usual kind from `MIN_TOV` (4) turnovers (every
kind tied for the most), and "Watch the ..." buttons for each kind's plays in the film viewer. League rates follow the Filters' team sizes;
a player's own leave out their outlier games. The classic "Turnover Types" panel still has the per-player bars. On 2026-12-18: 79
turnovers in even games, lost handles 41% and 0.9 points off each, bad passes 39% and 0.4.

## Every per-game stat per normal-length game (2026-12-18)

Asked "Where does my 6.4 two way come from even though the app has me second at 4.7", then "Normal length for all per game stat". The
headline, stat table and Two-Way ranking already used `twoWayPer25` (total over the games' summed `paceOf`, times `PER` 25), while the
Leaderboard's "a game" stats and several cards took a plain average, so a short game counted as much as a long one. Now every per-game
number is a total over normal-length games: `normalGames(games)` (sum of `paceOf` / PER) and `perNormalGame(total, games)` in stats.ts.
Moved: the Leaderboard's rates (`a.pace` in rankBoard.ts, the models over `gamesWorth`), Win chance added (`gamesWorth` on wpaPlays rows),
Points against true shooting (`ptsPer25`), shot choice and making, turnovers a game in How the ball gets lost, This season against last,
the season preview's points, Do players tire?, Who makes you better, the award race's Most improved, and the form rating (each game's
Points added per normal game, its noise scaled by the game's length, `worth`, in `filter` and `measure`; the strict check in form.test.ts
weighs each game's miss by its length too). Left on purpose: the models that play games out trip by trip (player sim, dream matchup,
guard plan) and fantasy, which score real games. `boardNote` says "a game means a normal-length game".

## Lineup lab (2026-12-20)

Asked "5" of six pitched ideas. `src/lib/lineupLab.ts`, card `LineupLabCard` (`src/components/LineupLab.tsx`): a view beside Best trios on
the Stats page's Matchups tab, and "<name>'s lineups" on the Player page's Matchups tab. Every pair or trio on one team (Pairs and Trios
switch), points scored and allowed per `PER` (10) trips from the filmed trips they shared (`gameSides` in possessions.ts; nobody subs, so a
group plays every trip of its team's game), each side leaned on the league's points a trip by `LEAN` (30) trips, net scored less allowed,
`MIN_GAMES` (2) together, italics under `THIN` (60) trips. Filmed, finished games whose team sizes the Filters allow. `lineups.ts` is
something else (win records for pairs and trios, the deep dive's Lineups tab). On 2026-12-20 (even games, league 6.3 a 10 trips): Adam and
Evan +2.4, Ben and Lukas +1.6, Adam and Ian +1.4 over 86 trips, Alex and Viraj -3.1.

## Net rating (2026-12-20)

Asked "could we from this extrapolate net rating?" after Lineup lab, then "Yes" to the adjusted version. `src/lib/netRating.ts`, card
`NetRatingCard` (`src/components/NetRating.tsx`) on the Stats page's Winning tab after Win chance added, and on the Player page's Winning
tab with their row picked out. Each side of each filmed game is one row (points a trip against the league's, weighed by its trips) on
its players' offense and the other team's defense, all fitted at once by ridge regression (RAPM), so a player's teammates and opponents
are taken out; nobody subs, so everyone plays every trip. Ratings per `PER` (10) trips, offense, defense (points kept off, positive is
good), net, an 80% range (`RANGE_Z`), and On court (the plain team margin with them). `PRIOR_SD` 0.5 a side, chosen by `holdOut` (each
game called from the others). Defense starts from `BOX_DEF` (half) of the player's own Points-added defense per trip faced instead of
zero (asked the same day, "Am I not the leagues best defender?" then "Yes at least until a greater sample size": Ben leads Who stops whom
and the Defender race, but two games beside Reilly and Lukas made plain plus-minus blame him); the games outweigh it as they add up.
On 2026-12-20, 6 even games, squared miss per trip: no starting point 23.6, defense half 22.4, defense all 23.2, offense half 24.9,
offense all 29.3 (Points added gives the shooter a make's whole value), calling every game even 26.2, so offense starts at zero
(`BOX_OFF`). `MIN_GAMES` 2, italics under `THIN` (60) trips. Same games as Lineup lab. Then: Evan +0.8, Adam +0.7, Ben +0.3 (defense
-0.2 to +0.1) ... Viraj -1.0. In the shared copy for Poolean.


## Net rating by part, adjusted defense, which stats mean something (2026-12-20)

Asked "are there any other stats like this to add", then "do all but make sure none are redundant" of six. Two folded into what was there:
- Net rating's "By part" view (`parts` and `expected` on `NetRow`, netRating.ts): each side's points a trip split as What decided games
  splits a margin (`FACTORS` in insight.ts: shot quality from `leagueYardstick`, shot making, turnovers and offensive rebounds each at the
  league's points a shot, everything else), every part fitted the same way, so they add back to the net exactly. Offensive rebounds is the
  adjusted rebounding rating (no separate card). Expected is net less making; holdOut 23.1 against 22.6 for the net, so it shows the net
  without the luck of makes, not a better forecast yet. Defense now starts from BOX_DEF (half) of each player's own defensive plays part by
  part (guarded shots' quality and making, forced turnovers, defensive rebounds at the league's keep rate), not Points added's one number
  (22.4 before, 22.6 now). On 2026-12-20: Evan +1.1, Adam +1.0, Ben +0.6 (quality +0.4, expected +0.7).
- Adjusted defense is in Who stops whom, not a new card: `adjustedDefense` (playerDefense.ts) fits every 2 and 3 on the shooter and each
  defender (share-weighted) at once, ridge leaning by PRIOR_SHOTS; `adjusted10` is the Saved per 10 tile and ranks the defenders. On
  2026-12-20: Adam +2.6, Ben +1.5 (raw +3.7 on 12 shots), Zach -0.7. `solve` lives in `src/lib/ridge.ts` for both.
- Which stats mean something (`src/lib/statSignal.ts`, `StatSignalCard` on the Models tab): for each Leaderboard box stat, split-half
  agreement across players (Spearman-Brown gives the filmed games until a player's number is half skill, `settle`) and how often the team
  whose players had more of it in earlier games won (`MIN_CALLS` 5). The Leaderboard's note adds the settle line once `NOTE_PLAYERS` (8)
  players can be checked (`settleLine`). Uses `addGame`/`boxValue`, pulled out of rankBoard.ts so both count the same way. On 2026-12-20
  only 5 players had 4+ even filmed games and 1 game could be called, so it mostly says too few. All three are in the shared copy.

## Quick or patient trips, adjusted shooting, did the better team win, shot choice by night (2026-12-21)

Asked "any more stats to add", then "All" of four pitched (each checked against what the site already had: shot creation, consistency, pace
and pass quality were already answered).
- Quick or patient trips (`src/lib/tripPace.ts`, `TripPaceCard` in `src/components/TripPace.tsx`, on the Stats page's and the Player page's
  Shooting tabs after Shooting by the score): every 2 and 3 by the seconds of video since its team got the ball (a make, a miss the other
  team got, or a live-ball turnover), quick under `QUICK` 6, long from `LONG` 15. Second chances after an offensive rebound, the first trip
  and gaps over `BREAK` 60 are left out; only games with every shot timed. Also "Given back": the other team's quick points right after a
  player's miss or turnover, per time. Ranked by long trips leaned by `LEAN` 5; `MIN_SHOTS` 10, italics under `THIN` 25. On 2026-12-21 (even
  games): the league 0.78 a shot quick, 0.91 in between, 0.38 long.
- Adjusted shooting (a column of Scoring when guarded): `adjustedFit` in playerDefense.ts is the one fit behind adjusted defense, now with
  the shooter's side (`shoot`, points a shot over the league's for a 2 or 3 against average defenders) and `faced` (the defenders they drew,
  share-weighted). On 2026-12-21: Evan +0.14, Ben +0.08, Adam +0.06 ... Ian -0.33 (who drew the easiest defenders).
- Did the better team win? (`betterTeam` in insight.ts, a section of What decided games): each game's margin less its shot-making part, a
  game flipped when that and the score name different winners (`CLOSE_CALL` 0.5), and each player's record against the expected record,
  wins and losses to shooting. On 2026-12-21: 1 of 6 even games flipped (August 16, Adam and Alex won by 11 with worse shots).
- Shot choice by night (a "By night" view of Shot choice and shot making, `early`/`late` on its rows): each player's filmed nights split in
  half, the expected points a shot of their shots in each, `MIN_HALF` 8 shots a half.
All four are in the shared copy for Poolean (`tripPace` in FILES; the answers include `tripPace` and `decided.better`).

## Six pictures: trip flow, player shape, passing web, every game at a glance, summer calendar, bounce-back (2026-12-21)

Asked "any other stats or ways to visualize data", then "All" of six pitched.
- Where a trip goes (`src/lib/tripFlow.ts`, `TripFlowCard` in `src/components/TripFlow.tsx`, Stats and Player Winning tabs after What decided
  games and Net rating): a flow chart from every trip's first ending (a 2, a 3, a live-ball turnover) to what the shot did (made, kept,
  the defense's ball, out of bounds) and what a kept miss led to. `orderedActions` (video order when every shot and turnover is timed, else
  the shot log's order) is shared with bounce-back. A player's version is the trips they ended first. On 2026-12-21: 238 trips, 0.63 a
  trip, 24% made on the first shot, 28% turnovers, 16% missed out of bounds (25 of 72 3s).
- Player shape (`src/lib/playerShape.ts`, `PlayerShapeCard` in `src/components/PlayerShape.tsx`): the eight "Plays like" traits as a radar,
  the league as the dashed ring, on the Player page's Overview after the scouting card, and on Settle it with both players (the page syncs the
  classic layer from App's toggles, passed through GamesPage, since the traits read it).
- Passing web (`src/lib/passWeb.ts`, `PassingWebCard` in `src/components/PassingWeb.tsx`, Stats and Player Passing tabs): every assisted make
  as a line passer to scorer, thicker for more, tap a name for only theirs. A picture of the classic Passing Chemistry grid.
- Every game at a glance (`src/lib/nightGlance.ts`, `NightGlance` in `src/components/NightGlance.tsx`, the night recap above Results): each
  game's win-chance line from `timelineOf`, small and side by side, with the comeback or lead changes.
- A player's summer (`src/lib/summerCalendar.ts`, `SummerCalendarCard`, Player History tab after milestones): a tile per league night, the
  record that night, the grade on filmed nights, dashed when missed; every result counts whatever the filters.
- Bounce-back (`src/lib/bounceBack.ts`, `BounceBackCard`, a view beside Do players tire? and Ring rust, and on the Player History tab): the
  player's own next shot after a miss or turnover against their usual, leaning by `LEAN` 8, and how often a mistake follows a mistake. On
  2026-12-21 the league scored 0.75 a shot after a mistake against 0.76 overall: no carry-over.
All six libs are in the shared copy for Poolean.

## Summer race, points recipe, partner grid (2026-12-21)

Asked "plan and make more of these fun charts while I sleep". Pitched four; "when they score" (early, middle or late in a game) was dropped
because Shooting by the score already splits late in games.
- The summer race (`src/lib/winRace.ts`, `WinRaceCard` in `src/components/WinRace.tsx`, Stats History tab and Player History tab after the
  summer calendar): each player's wins added up night by night through a summer, the five ahead in colour, "Over .500" for wins less losses,
  `nightsInFront` for nights in the lead. Every result counts whatever the filters; `MIN_GAMES` 5. On 2026-12-21: Ben 33, Adam 27, Zach 17;
  Ben led after all 10 nights on wins, 6 of 10 on over .500 (Viraj 5).
- Points recipe (`src/lib/pointsRecipe.ts`, `PointsRecipeCard`, Stats and Player Shooting tabs after Quick or patient trips): a normal-length
  game's points split into 2s and 3s on their own or off a pass, and free throws, one bar a player. `MIN_GAMES` 3, filmed games under the
  Filters. On 2026-12-21 (even games) 48% of league points came without a pass; Evan 6.9 a game (64% off passes), Adam 41% from assisted 3s.
- Partner grid (`src/lib/partnerGrid.ts`, `PartnerGridCard`, a view in the Stats Matchups block and on the Player Matchups tab): every pair of
  regulars' record on the same team, coloured by the win rate leaned to even by `LEAN` 5 (as lineups.ts), plain under `MIN_PAIR` 3, players
  with `MIN_PLAYER` 8 results (at most 12). Uneven games only when the Filters include them. The player's row and column are outlined, never
  faded. On 2026-12-21: Ben and Evan 7-0, Ben and Lukas 7-1, Adam and Zach 2-11.
All three are in the shared copy for Poolean.

## Shot mix by time and five more pictures (2026-12-23)

Asked "shot mix by time? And plan others like the ones you've been doing", then "do all and also build a shot mix by time of possession and
make shot mix by time person to person". All follow the Filters except the lead tracker, and all libs are in the shared copy for Poolean.
- Shot mix by time (`src/lib/shotMix.ts`, `ShotMixCard` in `src/components/ShotMix.tsx`, Stats and Player Shooting tabs after Quick or
  patient trips): every 2 and 3 by kind (catch and shoot, drive, own move, dunk, deep heave), split by stage of the game (thirds of the
  target by the leading score before the shot), time on the ball (tripPace.ts's quick, in between and long) or night, for the league or one
  player with the league's bar under it, then "Person to person": everyone's bar for one slice. `MIN_SHOTS` 20 a player, `MIN_SLICE` 4 to
  show a slice, italics under `THIN` 12. On 2026-12-23 (even games, 196 shots): 3s went from 30% of shots in the first third to 41% in the
  last, drives 22% to 12%, heaves 12% to 23%.
- Where they get scored on (`src/lib/defenseMap.ts`, `DefenseMapCard`, Defense tabs): points allowed a shot by court zone against the
  league's guarded shots there, a double team split in half, leaned by valueMap.ts's `LEAN`. `MIN_GUARDED` 8. Blue is fewer points.
- League style map (`src/lib/styleMap.ts`, `StyleMapCard`, a view in the Stats Matchups block and the Player Matchups tab): the eight "Plays
  like" traits flattened to two directions (principal components, signs fixed so it never flips), with the traits that make each direction.
- Scorer or creator (`src/lib/roleMap.ts`, `RoleMapCard`, Passing tabs): shots against assists a normal-length game, lines at the middles.
- Off a pass or on their own, by spot (`src/lib/passMap.ts`, `PassMapCard`, Passing tabs): every make on the court. The points recipe has
  the same split by player; this one is where.
- Lead tracker (`src/lib/leadTracker.ts`, `LeadTrackerCard`, Stats Winning tab): each filmed game's margin as a two-colour band on one
  scale, with the winners' biggest hole. Every game counts, like records. Night at a glance shows win chance, not the score.
`src/components/CourtMap.tsx` is the half court these draw on, and `src/lib/labelSpots.ts` keeps names on a scatter off the dots.

## Score map, who showed up, who took it from whom, who carried, every game as a dot (2026-12-23)

Asked "Keep going with visualizing data". Each was checked against what the site already had. All five libs are in the shared copy for Poolean.
- Score map (`src/lib/scoreMap.ts`, `ScoreMapCard` in `src/components/ScoreMap.tsx`, Stats Winning tab after Lead tracker): a square for every
  score to the target (`possessionOdds` at the league's `tripRates`, even teams, the average of having the ball and not), as win chance or as
  "Next basket" (win chance if we score the next 2 less if they do), with dots where filmed games stood. `MIN_TRIPS` 60. On 2026-12-23, to 16:
  the first basket is worth 19%, one at 8-8 29%; 90% sure takes a 7-point lead with them on 5, 5 with them on 10.
- Who showed up (`src/lib/turnout.ts`, `TurnoutCard`, Stats History tab after the summer race): every player by every night of a summer with
  the record that night. The whole league's version of a player's summer calendar. Every result counts whatever the filters.
- Who took it from whom (`src/lib/takeaways.ts`, `TakeawaysCard`, Defense tabs): forced live-ball turnovers and blocks as a flow from who lost
  the ball to who took it. Steals and blocks alone were too thin (21 and 7 in even games), so it counts everyone credited with forcing a
  turnover (`opponentId`): 67 takeaways, 6 of them blocks. `MIN_TAKES` 10.
- Who carried (`src/lib/pointShare.ts`, `PointShareCard`, Shooting tabs after the points recipe): each player's share of their team's points
  against an even split, then each game's two bars. Stopped-early games out, `MIN_GAMES` 3.
- Every game as a dot (`src/lib/gameDots.ts`, `GameDotsCard`, Stats Trends tab and Player History tab): points, Two-Way or Points added a
  normal-length game, one dot a game. The average is the leaderboard's exactly (`charts4.test.ts`); games stopped early are hollow and left
  out of the range. The picture of the classic Consistency number.

## Too close to call, one to fix followed up, goals that suggest themselves (2026-12-26)

Asked "1-3" of a list of upgrades to what is already here.
- Too close to call (`src/lib/closeCall.ts`): every rate on the Leaderboard has `se` on its `BoardRow`, from how far each game strays from the
  player's own number, pooled over everyone (`errors`; nothing under `MIN_SPARE` 5 spare games). `rangeWords` is the middle 80%
  (`RANGE_Z` 1.28) and `places` gives a row the place of the first in its group ("T1") until one is clearly behind that first one (`TIE_Z` 0.67 of their joint error, about 3 in 4 sure; 1.28 for a few hours, until "Make the
  threshold for ties tighter"). Games won
  and played are facts and tie only when equal. Settle it (`debate.ts`): each row has `close`, `rowWinner` and `verdictWords` give the
  verdict, and close rows count for nobody. Win rate and head to head go by coin-flip spread, defense by `SHOT_SD` a shot. On 2026-12-26 Ben
  against Zach was 9 to 0 with 1 too close, Ben against Adam 4 to 0 with 6 too close.
- One to fix, followed up (`followUp` and `watch` on `NightReport`, `followWords`): the kind of mistake the last filmed night's play to fix
  was (a turnover by its logged kind, a miss as close shots, longer 2s or 3s), counted that night against this one. "Better", "About the
  same" or "Still one to work on" only with `ENOUGH_SHOTS` 5 each night or `ENOUGH_TOV` 3 between them; otherwise just the numbers. The
  latest night says what the next report will check.
- Suggested goals (`src/lib/goalIdeas.ts`, in the Summer goals card on your own page): the scouting report's Work on lines (`workOnLabels`)
  that a goal can measure, aimed at the league's number from last summer, or half again their own (`REACH` 1.5) when that is nearer. One
  tap saves it to the next free slot. New goal kinds `closePct` (`isCloseShot` in scouting.ts) and `tovpg` (`low`: met by staying under);
  `save_season_goal` accepts both (migration `season_goals_close_shots_and_turnovers`), and `goalIdeas.test.ts` checks that supabase/goals.sql
  lists every kind. Poolean's goals are stored by its own server, whose hook has its own list.

## More summer goals (2026-12-27)

Asked "Add more goal options": 14 more kinds, 25 in all, under headings in the picker (`group` in goalDefs.ts). New: points and 3s all summer,
percent on 2s, 3s in one game, misses out of bounds a game, games without a turnover, offensive rebounds, rebounds in one game, steals and
blocks, stops, Two-Way, games won, wins in a row, nights played. `total` goals add up over the summer and need no sample; `best` ones are one
game's mark. Per-game goals are now per normal-length game (`perGame`), checked equal to the Leaderboard on live data. The "Last summer"
hint (`lastSummerWords`) counts every result for wins, streaks, games and nights (`results`, the old site's list too), and says how many
filmed games a film total comes from. "Steals" on the scouting report now suggests steals and blocks. A new kind goes in goalDefs.ts,
supabase/goals.sql (apply it before pushing) and `GOAL_KINDS` in Poolean's web/pb_hooks/poolean_lib.js; tests on both sides check the lists match.

## Fewer things on screen (2026-12-28)

Asked "can you simplify anything else", then "Go all" of three. The Games page was 9.3 phone screens long, now 7.3: before opening night "Who makes a
jump?" and "Preseason predictions" are each one line until tapped (`PickFold` in Predictions.tsx, "Pick now" or "You're in"), and the award race
shows MVP with the rest folded. In Poolean: chart notes keep to two lines with More (`src/components/MoreNote.tsx` there), and the live screen
tells the scorer only "Tap +1, +2 or +3 when someone scores." (tapping a name still opens the other stats).

## Tonight counts in fair teams (2026-12-28)

Asked "can days performance effect balanced teams semi heavily", "even though we only have points", then "just do however much it helps".
`src/lib/tonightForm.ts` (in the shared copy): each finished game that day gives a player two numbers, their result less what the odds said and
their points against an even share of the game's, each averaged with one empty game (`LEAN`). How far each moves the odds is measured, not
picked: `nightWeights` fits both on every past game with an earlier one the same night (`pastCalls`, odds from earlier nights only), zero or
more, leaning to zero by `PRIOR_SD` 1, and refits with every new game. On 2026-12-28, 38 games: results 0.3, points 0 (they made the calls
worse), log loss 0.434 against 0.438, about 3 points of win chance for someone who has won three straight. The balancer (`nightFormOn` in
balance.ts, by the card's game date) ranks and shows odds with it and names who is up and down; Poolean's Who's next does the same. No other
odds use it.

## Games logged in Poolean count here (2026-12-28)

Asked "1-4" of a plan for the app. Poolean keeps its games in its own database and every stat reads this league row, so a win logged there next
summer would have counted for nothing until it was entered here again. `src/lib/pooleanGames.ts` (`withPooled`, in the shared copy) lays
Poolean's finished games over the league data as it is read, on both sides; nothing is written. Each game counts once: the same id (Intel's
games kept Poolean's ids), else the same teams on the same day, the same winner first; games up to the old results' last day are left out. A
live-scored one brings its baskets as `liveScores`. Here `usePooled` (`src/lib/pooledCloud.ts`) reads `https://poolean.net/api/v1/games` 1.2 s
after opening, every 5 minutes and on coming back, keeps them on the phone (localStorage `pooleanPooledGames`), and names newcomers from
`/players`. The build's `fetchLeague` does the same. They carry `fromPoolean` and are never saved: `update` in App runs an edit on the
laid-over data and `settlePooled` keeps only the ones the edit changed (adding a video or stats makes it an ordinary game, so "Use the live
baskets" works), and the classic tools' copy goes through `dropPooled`. `real` in App never holds them. The game log has no Delete on one
(delete it in Poolean). The Leaderboard's Points a game counts live-scored games that were not filmed ("3 scored games"); every other box
stat still needs film. On 2026-12-28 there was nothing to add, so every number was the same.

## Hot and cold, the heartbeat, every result, where everyone ranks, what was riding on it (2026-12-30)

Asked "Can we also get more fun graphs and charts". Five, each checked against what the site already had; all in the shared copy for Poolean,
where every one answers a tap. `src/lib/charts5.test.ts` checks them.
- Hot and cold (`src/lib/hotCold.ts`, `HotColdCard`, Shooting tabs after Shot mix by time): a player's points a shot over their last `WINDOW`
  10 shots as a line round their own average, with the band ten shots swing by luck alone (`usual`). `MIN_SHOTS` 20; follows the Filters.
- The heartbeat of a game (`src/lib/heartbeat.ts`, `HeartbeatCard`, Stats Winning tab after Lead tracker): every shot and turnover on a clock,
  Team A up and Team B down, the longest dry spell shaded and the busiest minute in words. Gaps over `BREAK` 60 s count as 60. Every timed game.
- Every result (`src/lib/resultStrip.ts`, `ResultStripCard`, History tabs after the summer race): a mark a game, up for a win, with the longest
  runs each way in full color. Every result counts whatever the filters; `MIN_GAMES` 8.
- Where everyone ranks (`src/lib/rankLadder.ts`, `RankLadderCard`, Stats Overview after Rankings, Player Overview after Player shape): a line a
  player down sixteen stats, first at the left: seven from the box score, then nine advanced (asked the same day: "Add points added and the
  other advanced stats"): Two-Way and its halves, Points added, points over average, win chance, Clutch squared, net rating
  and points saved (Who stops whom's, in place of stops a game, asked the same day: "something more representative of defense then stops"). The
  Leaderboard's numbers (`LADDER`), for anyone who qualifies in `MIN_STATS` 12 of them, a gap where they do not.
- What was riding on it (`src/lib/ridingOn.ts`, `RidingOnCard`, Winning tabs): a dot a play by the gap in win chance between what happened and
  the other way it could have gone (the Odds tab's `whatIfs`), `BIG` 0.2 marked. A missed 3 sits further right than a made 2 partly because it was
  worth more, so "in of big" is not a clutch rate. `MIN_PLAYS` 15.

## Clearer charts in place of tables (2026-12-30)

Asked "Any other graphs that would be insightful or replace worse looking data?", then "Do all of it". `src/lib/charts6.test.ts` checks them; in the shared copy.
- Who takes on the most (`src/lib/defenseLoad.ts`, `DefenseLoadCard`, first on the Stats Defense tab): share of the guarding against points saved
  (Who stops whom's), in place of the classic Defensive Load table. The load is the classic one exactly; the Player page keeps the classic panel.
- Net rating's Net view is a dot on its likely range for each player; Offense and Defense are views of their own (bars from zero, no range).
- Shot types (`src/lib/shotGrid.ts`, `ShotGridCard`, Shooting tab, in place of Shot Type Efficiency): a square a player and kind, size how often, color points a
  shot against the league's average shot leaned by `LEAN` 6. Tap one for its shots.
- How the ball gets lost has one bar a player split by kind, in place of Turnover Type Breakdown and Turnover Type Mix; tap a player for the plays.
- Lineup lab is a scatter of points scored against points allowed, the best and worst three named, every group a row under it.
- A player's Points added is a waterfall (`src/lib/waterfall.ts`, `PartsWaterfall`), in place of the list of parts.
- Two-Way/G Rank Over the Season is gone (two dates of flat lines). Second-Chance Points Allowed and Points off Takeaways are hidden until 4 players have 8
  plays each (`src/lib/enoughFilm.ts`, `waitingPanels`), from the page and Jump, and come back on their own.

## Deserved score, a shot by distance, and dumbbells (2026-12-31)

Asked "All" of a chart plan. `src/lib/charts7.test.ts` checks them; the libs are in the shared copy.
- Deserved score (`src/lib/deservedScore.ts`, `DeservedScore` on the game page's Shots tab): the lead shot by shot as it was, against what each
  team's shots were worth (`leagueYardstick`), then each player's points over their shots' worth. One game's own line, so whatever the Filters;
  not for a game stopped early. "Did the better team win?" also counts turnovers and rebounds its own way, so its margin differs a little (2.1 against 1.7
  on August 16, when Ben and Zach lost by 11).
- What a shot is worth by distance (`src/lib/shotCurve.ts`, `ShotCurveCard`, Shooting tab, in place of the classic TS% by Shot Distance): points a
  shot in steps of `STEP` 12 from the net with the likely range; a 2 and a 3 never share a step. On 2026-12-31: 1.29 close in, 0.33 from mid-range, 0.79
  just inside the line, 0.43 just past it.
- Shot distance and Shot distance against (`src/lib/distanceGrid.ts`, `DistanceGridCard`, Shooting and Defense tabs, in place of the classic tables): the
  Shot types grid by distance, colored against the league from the same distance.
- `Dumbbell` (`src/components/Dumbbell.tsx`): two dots a player on one scale, for Scoring when guarded, Shooting by the score and Quick or patient
  trips (a dot there needs `MIN_SIDE` 4 shots). `SquareGrid` draws Shot types, Shot distance and Stat Strengths. Its numbers have no box behind them (asked 2026-12-31): `readsOn` picks black or white. Shot choice and shot making opens on a
  scatter. What decided games opens with its bars showing.
- Hidden until there is more film (`enoughFilm.ts`): Close-Game Shooting and Defense (4 players with 3 close games and 8 shots) and League TS% Over
  Time (4 nights). The classic Comeback Tracker is Lead tracker's "Comebacks" view.
- Less clutter (asked 2026-12-31, "Do all" of six): Where a trip goes has its labels inside boxes with bands only between them; the matchup grids and Passing chemistry
  fit a phone and leave empty pairs blank; circles on the court maps have no ring and thin ones take italics; the Partner grid has no dashed boxes; players
  short on one side of a Dumbbell fold into "Too few shots" (`src/lib/fewShots.ts`). In Poolean, table bars have no edge line and plain counts are grey (`barKind`).

## He and she from the league data, and tables redrawn (2026-12-31)

- Asked "Use he/she as marked in intel": all 22 players are marked (Josh and Joe he, set 2026-12-31). A line about one player goes through
  `forPlayer(id, text)` (pronouns.ts) wherever the text says they, their or them; a line about anyone in general keeps they.
- Asked "Also improve more graphs/stats and stuff": Who's improving, Is a 3 worth it? (by score, and player by player at the score picked) and Which end is
  better? (`Direction.tsx`, in place of the classic lists) are two dots a row. `Dumbbell` takes a `kind` (points, pct, signed; `dumbbellScale.ts`), and `right`
  and `under` for words in place of the change. Second chances (`secondChances.ts`, `SecondChances.tsx`) is a bar a player, a rebound with no video time
  shown apart instead of as a miss. `charts8.test.ts` checks them; both libs are in the shared copy.
- Cut on both sites the same day (Ben: "cut those charts"): Shooter-Quality-Adjusted Defense ("Against good shooters"; it took a make rate from a true
  shooting rate, so nearly everyone read as above expected, and Who stops whom answers it) and Wide-Open Shooting (Scoring when guarded has open against
  guarded). Hidden until there is more film, then back by themselves: weather (6 filmed nights, for editors too) and Forced Turnover Credit (4 players
  with 8 strips, `enoughFilm.ts`). Do not re-pitch the two that were cut.
- Clip reviews put back (2026-12-31, Ben: "Yes restore the data"): the 117 reviews and the August 10 video start lost to the old copy came from snapshot 190,
  and the leftover Reilly, Ben and Phillip draft was removed. Snapshot 200 is the data just before.
- The last seven plain tables, redrawn (2026-12-31, Ben: "I like the non table charts better then the old tables", then "Yes redraw all seven"): `src/lib/tableCharts.ts`, cards in
  `src/components/TableCharts.tsx`, on the Stats page (the Player page keeps its classic panels). Shot-making added (points every 10 shots, left and right of zero), Misses out of bounds, On their own or off a pass
  (self-creation, with balls lost trying), How hard they contest, Rebounds won (against an even share for the team sizes played), Who they played with and against (Two-Way
  a game of teammates across, opponents up). Turnover % joined How the ball gets lost (`rate`). A tap gives the exact numbers and the film. `tableCharts.test.ts` holds each to its old table on
  live data; the one difference is a missed free throw, no longer counted as a miss. In the shared copy. From here on a new stat is drawn first, and a table only where exact numbers must be looked up.
- The Player page's old tables, drawn (2026-12-31, Ben: "Redraw the older panels on Intel's Player page too"): `src/lib/playerCharts.ts` and `src/components/PlayerCharts.tsx`. `DRAWN` is keyed by the
  classic panel's title and takes its place in the same tab, so search and jump are unchanged: Shot Types, Self-Creation, Resistance, Shooting by Direction, Passing Quality, Assisted By, Defensive Load,
  Contests, both Head-to-Heads, Old Site Seasons, the Game Log (a bar a game, a tap for the whole line) and Highlights & Lowlights (the clips themselves). The league charts among them are TableCharts' and
  DefenseLoad's with `bare` (no card) and `highlight` (that player). Turnover Mix is dropped for How the ball gets lost; Who stops whom's two tables are two-dot rows. Maps, trend lines, awards and tiles
  were pictures already and stay classic. `playerCharts.test.ts` holds each to its old table on live data (a free throw no longer counts as a shot nobody guarded). Not in the shared copy.

## Wins against the odds, spot owners, points piling up, rankings by night (2026-12-31)

Asked "After all this is done any more nice data visualizations", then "Do all" of four. `src/lib/charts9.test.ts` checks them; all four libs are in the shared copy.
- Wins against the odds (`oddsRace.ts`, `OddsRaceCard`, Stats and Player Winning tabs): a line a player, wins less the wins the pre-game calls expected
  (`matchups` in evenTeams.ts). Every result with a call, whatever the Filters; `MIN_GAMES` 8; bold when past luck (`LUCK_Z` 1.28). On 2026-12-31: Adam +2.9 (within luck),
  Evan +2.7 and Zach -3.5 (both past it), Ben -0.8.
- Who owns which spot (`spotOwners.ts`, `SpotOwnersCard`, Shooting tab): the face of whoever scored the most points from each part of the court. Under `MIN_POINTS` 4 or more
  than `MAX_SHARE` 2 level is up for grabs. Follows the Filters, so uneven games are out by default: Evan has close range, Ben 2s from the left, Adam three spots.
- How the points piled up (`pointsRun.ts`, `PointsRun` on the game page's Shots tab): each scorer's points basket by basket from the odds timeline's steps, so a live-scored game has one without film.
- Power rankings, night by night (`rankRace.ts`, `RankRaceCard`, History tab): the 15 ranked nights of summer 2026 as crossing lines, a face at first each night. In Poolean it sits
  inside Old power rankings, the one place they show, in place of the small line a player.

## Who beats whom, tug of war, how the teams moved, everyone's shots (2026-12-31)

Asked "What else along these lines", then "All" of four. `src/lib/charts10.test.ts` checks them; all four libs are in the shared copy.
- Who beats whom (`beatGrid.ts`, `BeatGridCard`, a view beside the Partner grid and on the Player page's Matchups tab): every regular's record against every other, read along the
  row. Every result whatever the Filters, so a square always equals Settle it, which a tap opens. On 2026-12-31 the biggest edge was Lukas over Zach, 8-0.
- Tug of war (`tugOfWar.ts`, `TugOfWarCard` on Settle it, 3+ meetings): the lead between two players, a step a game.
- How the teams moved (`nightTeams.ts`, `NightTeamsChart` on the night recap, 3+ games): a column a game, winners shaded, a line a player. Every result of the night, filmed or not, so its
  game numbers can differ from the Results list, which holds this site's games only. Each game is turned the way that moves the fewest people.
- Everyone's shots (`shotSheet.ts`, `ShotSheetCard`, Shooting tab): a small court a player, the same shots as Who owns which spot.
- `pairRecord` takes the league data now: before, Settle it, search and the tale of the tape read the old site's list alone and would have missed every game of a new season.

## Last summer behind this one (2026-12-31)

Asked "2 4" of four. `src/lib/lastSummer.ts` (in the shared copy): The summer race, Wins against the odds and Tug of war draw one player's (or pair's) line from the summer before, dashed, lined up
by night (by meeting for Tug of war), with a sentence ("Ben: 11 wins after 4 nights, 3 more than at the same point in summer 2026."). Nothing shows until two summers are ready. A summer is ready after `MIN_NIGHTS` 3
nights with three players at the chart's own minimum (`readySummers`), so the first two nights of a new summer leave last summer up on these and on Who showed up; before, the charts vanished until then.
`lastSummer.test.ts` tries it on a made-up 2027 (`PRETEND=<file>` writes that league for pictures).

## Four charts cut, four waiting for film (2026-12-31)

Asked "Do all" of a trim list, on both sites. Do not re-pitch the cut ones.
- Cut, since another chart shows it: Assist Connections (Who passes to whom), On their own or off a pass (Points recipe; also the Player page's Self-Creation tab), Consistency (Every game as a dot), Who they
  played with and against (Strength of schedule). The classic maths stays in legacy-core.
- Hidden until there is more film, then back by themselves (`src/lib/waitingCards.ts`, `cardReady`, shared; the classic panels that wait are in `enoughFilm.ts`): Lineup lab (`LINEUP_PAIRS` 6 pairs with
  `LINEUP_GAMES` 4 games together), Do players tire? and Early or late? (`TIRE_NIGHTS` 4 nights with a filmed first, second and third game), Hot and cold (`HOT_PLAYERS` 6 with `HOT_SHOTS` 30 shots), Did
  the rule change work? (3 filmed games each side). They follow the Filters, except the rule change. A card that leans on a few games should wait the same way.

## Gameplan (2027-01-01)

Asked "How can i gameplan certain players", "What about general rules and principles", then "Sure" to a card. `src/lib/gameplan.ts` (in the shared copy), cards in
`src/components/Gameplan.tsx`: "How to play <name>" on a player's Matchups tab, "Gameplan" with a picker on your own, and "Your gameplan" on both live screens until the first
basket (tonight's opponents, the one Who should guard whom gives you first; nothing for someone not playing). Up to 3 things to do on defense (take away or live with a kind of shot,
get a hand up, press the ball or the passing lanes, make them use the clock) and 2 on offense (go at them or move the ball, drive at them, look after the ball), each with its
count, then what has happened between the two of you, your own best and worst shot, and "Against anyone" (each line only while the league's numbers say so).
- Every filmed game whatever the Filters, each number leaned on the league by `LEAN` 6 shots. Minimums: 5 shots of a kind, 8 guarded, 8 each side of a split, 5 turnovers; italics under `THIN` 25
  filmed shots. Someone with nothing past the minimums gets no card.
- Everyone sees the same lines about everyone, so an opponent can read Ben's.
- Film behind every line, newer summers, and a check (2027-01-01, asked "2 3 4"): each `Tip` carries its `plays` and a "Watch 17 plays" button (`tipPlays`; a play two people guarded counts half in the text and once in the
  list). A game from an earlier summer counts `OLD` 0.5; a line with `MIN_KIND` shots in both gives them side by side ("10 of 15 this summer, 3 of 15 last summer"), and `changed` says so past `CHANGE_Z`. Nothing differs until a 2027
  game is filmed.
- Did the plan work? (`src/lib/planCheck.ts`, in the night report, shared): up to 3 lines on that night's opponents, the plan from earlier nights only (`goingIn`) against the games they were on the other team. Worked,
  Did not work, or About as usual.
- Opened, not shown (2027-01-01, asked: "something that needs to be opened by the user and they only get feedback if they look"): every gameplan starts closed on every visit, and on your own page no opponent is picked for you. Opening one is kept
  on that phone (`planLooks.ts`, shared; `planLooksStore.ts`, localStorage `pooleanPlanLooks`), and Did the plan work? shows on your own page only, for the opponents whose plan was opened after the last filmed night and by the day
  of this one (`lookedFor`). The app keeps its own, so a plan opened there is checked there.
- Your call first (2027-01-01, asked "1 3 4" of four interactive ideas; "Guess your grade" was not picked): on an opponent's plan you first say up to 2 things you think will work (`src/lib/ownPlan.ts`, `CALLS`), or skip with one tap, and only
  then see the numbers. Locked until your next filmed night. Did the plan work? checks your calls beside the plan's (`callChecks`, `callRecord` in planCheck.ts) and keeps a record ("you 2 of 3, the app 2 of 4"). Kept on that phone
  (`pooleanOwnCalls`, all three stores in planLooksStore.ts). Someone who has not said who they are goes straight to the numbers.

## Your one thing (2027-01-01)

`src/lib/focus.ts` (shared), `src/components/FocusCard.tsx`, on your own page above the summer goals: choose one of 13 things to work on (your scouting report's Work on first). The next night report opens with how it went against your usual
(`focusNight`, Better, About the same, Not yet, or Too few to tell), then the card asks Keep it or Change it. Kept on that phone (`pooleanFocus`), nobody else sees it. In Poolean it takes the place of the app's own pick in the party plan card.

## Challenges (2027-01-01)

`src/lib/challengeCore.ts` (shared: the 13 kinds, wording, score), `src/lib/challenges.ts` (the database half), `src/components/Challenges.tsx` under the summer goals, and a "Next up for you" step for one waiting on you. "More points a game than you this
summer": the other accepts or turns it down, it counts from the day they accept, and both pages show who is ahead, worked out from the league data and never saved. Table `challenges` (`supabase/challenges.sql`), readable by everyone, changed only through
`send_challenge` and `answer_challenge` with the phone's key: only a phone other than the sender's can answer, either side's phone can call one off, one of a kind at a time between two people, 5 going a sender. Poolean reads and saves the same rows.
Backed up nightly, and the restore rehearsal checks every rule. Stub the table when trying the page: never write test rows to it.

## Party day card, challenge record, challenge alerts (2027-01-02)

Asked "1 4 5" of five ideas (Run it back, rematches, and Team plan, a plan shared by a team, were not picked).
- Party day card (`src/lib/partyToday.ts`, shared; `src/pages/games/PartyDay.tsx`): first on the Games home on the day of a party (`gameNights`, or a game dated today), for someone who has said who they are. Your one thing, up to 3
  challenges (rivals who are coming first) and who is coming that you have made no call on, with the call made right there. Who is coming here is the night's answers and everyone already in a game today: a party booked in Poolean shares
  only its time. Poolean's Home knows the real list.
- Challenges finish on October 1 (`finishes` in challengeCore.ts): later games do not count, `answer_challenge` refuses to call one off after it, and one sent from then on is for the next summer (`challengeSeason`). Last summer's results stay on the pages
  until the next summer has a game (`lastResults`). `challengeRecords` is won, lost and even; one called off, unanswered or without enough games counts for nobody. On each player's challenges card, and "Challenge record" in the
  Hall of Fame, hidden until a summer's have finished.
- Alerts: `challenge_news` (`supabase/challengeNews.sql`) gets a row when a challenge is sent or accepted (a trigger) or its leader changes. The `challenge-alerts` function pushes each once to that player's phones with Game alerts on;
  the phone says whose it is through `set_push_player` (`tellAlertsWho`). `.github/workflows/challenge-leaders.yml` works out the leaders hourly with the site's own code (`scripts/challenge-leaders.mjs`, the league data from
  `scripts/league-data.ts`, which the build uses too) and hands them over with GitHub's signed token, so there is no secret: renaming that workflow or the repository breaks it. Passed is told once a day a challenge, and five sent a day a player.
  The app's own notifications come from Poolean's server reading `challenge_news`. Its words are in `src/lib/challengeWords.ts`, copied into the function and into Poolean's `web/pb_hooks/challenge_alerts.js`.

## Poolean's Home by moment, and practice night (2027-01-02)

- Asked "Do all" of five ideas. In Poolean: Home shows only what fits the moment (`src/lib/homeMoment.ts` there: a party on, one today, the two days after one, or none), and its profile's old tables are drawn from
  `playerCharts.ts`, which is in the shared copy now (`FILES`). Change a player chart's maths here, then copy.
- `docs/practice-night.md` is the checklist for trying everything on real phones. Never practice with a real party: ending one is kept for good in Poolean's history, and a real finished game starts the 2027 season on both sites.
- Counting which screens get opened (weekly totals, nothing about who) is a Poolean pull request labelled `needs-adam`: the App Store privacy answer comes first.
