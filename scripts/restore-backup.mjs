// Turns a nightly backup (.github/workflows/backup.yml, the run's artifact, unzipped) into one SQL file that puts it back. It connects to
// nothing: read the file, then run it in the Supabase SQL editor. When and how: docs/restore.md.
//   node scripts/restore-backup.mjs <backup folder> [table ...] > restore.sql      (no tables: all of them)
// The file is one transaction. It keeps the league data as it is now in league_state_history first, puts the backup's league data back,
// adds the backup's picks and replies (one changed since the backup is kept), never removes a row, and stops with nothing changed if a
// count comes out wrong.
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const KEYS = {
  league_state: ["id"],
  pickem_votes: ["game_id", "voter"],
  season_predictions: ["season", "voter"],
  rsvp_replies: ["night", "player"],
  prop_picks: ["game_id", "pid", "voter"],
  bets: ["game_id", "kind", "key", "voter"],
  fantasy_picks: ["week", "voter"],
  poty_votes: ["bracket", "match", "owner_hash"],
  season_goals: ["season", "player", "slot"],
  challenges: ["id"],
  film_notes: ["id"],
}

export function restoreSql(files, only = Object.keys(KEYS)) {
  const out = ["begin;"]
  for (const t of only) {
    const rows = files[t]
    if (!KEYS[t]) throw new Error(`Unknown table ${t}. One of: ${Object.keys(KEYS).join(", ")}`)
    if (!rows?.length) {
      out.push(`-- ${t}: nothing in the backup`)
      continue
    }
    const league = t === "league_state"
    if (league && (rows[0].data?.games?.length ?? 0) < 5) throw new Error("The league data in this backup has fewer than 5 games.")
    const tag = `$bk_${t}$`
    const json = JSON.stringify(rows)
    if (json.includes(tag)) throw new Error("Unexpected text in the backup.")
    const cols = [...new Set(rows.flatMap(Object.keys))].filter((c) => !league || c !== "updated_by") // the account may be a new one
    const list = cols.join(", ")
    const set = cols.filter((c) => !KEYS[t].includes(c)).map((c) => (league && c === "updated_at" ? "updated_at = now()" : `${c} = excluded.${c}`))
    const update = t === "film_notes" ? "nothing" : `update set ${set.join(", ")}${league ? "" : ` where ${t}.updated_at <= excluded.updated_at`}`
    if (league) {
      out.push(
        "select set_config('app.league_replace', '1', true);", // the save guard (supabase/history.sql): this is meant
        "insert into public.league_state_history (data, version_at, game_count, player_count)",
        "  select data, updated_at, coalesce(jsonb_array_length(data->'games'), 0), coalesce(jsonb_array_length(data->'players'), 0) from public.league_state;",
      )
    }
    out.push(
      `insert into public.${t} (${list})${t === "film_notes" ? " overriding system value" : ""}`,
      `  select ${list} from jsonb_populate_recordset(null::public.${t}, ${tag}${json}${tag}::jsonb)`,
      `  on conflict (${KEYS[t].join(", ")}) do ${update};`,
      `do $$ begin if (select count(*) from public.${t}) < ${rows.length} then raise exception '${t}: fewer rows than the backup'; end if; end $$;`,
    )
    if (league) out.push(`do $$ begin if (select jsonb_array_length(data->'games') from public.league_state where id = 1) <> ${rows[0].data.games.length} then raise exception 'league_state: wrong number of games'; end if; end $$;`)
    if (t === "film_notes") out.push("select setval(pg_get_serial_sequence('public.film_notes', 'id'), (select max(id) from public.film_notes));")
  }
  return [...out, "commit;", ""].join("\n")
}

if (process.argv[1]?.endsWith("restore-backup.mjs")) {
  const [dir, ...only] = process.argv.slice(2)
  if (!dir) {
    console.error("Give the backup folder.")
    process.exit(1)
  }
  const files = Object.fromEntries(
    Object.keys(KEYS)
      .filter((t) => existsSync(join(dir, `${t}.json`)))
      .map((t) => [t, JSON.parse(readFileSync(join(dir, `${t}.json`), "utf8"))]),
  )
  process.stdout.write(restoreSql(files, only.length ? only : undefined))
}
