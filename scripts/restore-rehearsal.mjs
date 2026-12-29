// Practises a restore on this computer only: builds the database from supabase/*.sql in a throwaway Postgres, restores a backup into it, and
// checks what came back, including that a player's phone can still change its own answers. Touches nothing online.
//   node scripts/restore-rehearsal.mjs <backup folder> [folder of Postgres programs, default /usr/lib/postgresql/16/bin]
// As root it runs Postgres as the "postgres" user, which Postgres insists on. The practice database stays in the temporary folder it names
// at the end.
import { execFileSync } from "node:child_process"
import { chmodSync, chownSync, mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { KEYS, restoreSql } from "./restore-backup.mjs"

const [dir, bin = "/usr/lib/postgresql/16/bin"] = process.argv.slice(2)
if (!dir) {
  console.error("Give the backup folder.")
  process.exit(1)
}
const root = process.getuid?.() === 0
const home = mkdtempSync(join(tmpdir(), "restore-rehearsal-"))
if (root) {
  const id = Number(execFileSync("id", ["-u", "postgres"]))
  chownSync(home, id, id)
}
chmodSync(home, 0o700)
const run = (cmd, args, input) =>
  execFileSync(root ? "runuser" : join(bin, cmd), root ? ["-u", "postgres", "--", join(bin, cmd), ...args] : args, { input, cwd: "/", maxBuffer: 1e8, stdio: cmd === "pg_ctl" ? "ignore" : "pipe" })
const sql = (q, db = "league") => run("psql", ["-h", home, "-d", db, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"], q).toString().trim()
const text = (v) => `$q$${v}$q$`
let failed = 0
const check = (name, got, want) => {
  const ok = String(got) === String(want)
  if (!ok) failed++
  console.log(ok ? "ok  " : "FAIL", name, ok ? got : `got ${got}, wanted ${want}`)
}
const load = (d) =>
  Object.fromEntries(
    Object.keys(KEYS).map((t) => {
      try {
        return [t, JSON.parse(readFileSync(join(d, `${t}.json`), "utf8"))]
      } catch {
        return [t, []]
      }
    }),
  )
const FILES = ["schema", "history", "labels", "storage", "pickem", "predictions", "rsvp", "props", "poty", "goals", "filmNotes", "bets", "fantasy", "awards", "alerts", "ruleSuggestions", "rls-initplan"]
const build = (db) => {
  sql(`create database ${db}`, "postgres")
  // What Supabase itself provides, as far as these files use it.
  sql(
    `create schema extensions; create schema auth; create schema storage; create schema net;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid, bucket_id text, name text);
    create function net.http_post(url text, body jsonb default null, params jsonb default null, headers jsonb default null, timeout_milliseconds int default 0) returns bigint language sql as 'select 1::bigint';`,
    db,
  )
  for (const f of FILES) sql(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), "utf8").replace(/create extension[^;]*;/g, ""), db)
}

try {
  run("initdb", ["-D", join(home, "data"), "-A", "trust", "-E", "UTF8"])
  run("pg_ctl", ["-D", join(home, "data"), "-w", "-l", join(home, "log"), "-o", `-c listen_addresses='' -k ${home}`, "start"])
  sql("create role anon; create role authenticated; create role service_role", "postgres")
  build("league")
  const files = load(dir)
  sql(restoreSql(files))
  const games = files.league_state[0].data.games.length
  check("games back", sql("select jsonb_array_length(data->'games') from league_state"), games)
  check("the league data is the same, word for word", sql(`select data = ${text(JSON.stringify(files.league_state[0].data))}::jsonb from league_state`), "t")
  for (const t of Object.keys(KEYS).slice(1)) check(`${t} back`, sql(`select count(*) from ${t}`), files[t].length)

  // A league emptied by mistake: it comes back, and the emptied copy is kept in the history.
  sql(`update league_state set data = '{"games":[],"players":[]}'`)
  sql(restoreSql(files, ["league_state"]))
  check("back after being emptied", sql("select jsonb_array_length(data->'games') from league_state"), games)
  check("the emptied copy is in the history", sql("select count(*) > 0 from league_state_history where game_count = 0"), "t")

  // Made-up answers from a phone, backed up with the backup's own lists of columns, restored into a second database.
  const K1 = "phone-one-secret-key"
  const K2 = "phone-two-secret-key"
  const h = `encode(sha256(convert_to('${K1}', 'UTF8')), 'hex')`
  const [a, b, c, d] = files.league_state[0].data.players.map((p) => p.id)
  const g = files.league_state[0].data.games.find((x) => x.scoringEvents?.length)
  const note = (n) => `add_film_note(${text(g.id)}, ${text(g.scoringEvents[0].id)}, '${n}', ${text(a)}, '${K1}')`
  const week = sql("select (date_trunc('week', (now() at time zone 'America/New_York')::date) + interval '7 days')::date")
  const roster = (ids) => `save_fantasy_pick('${week}', ${text(a)}, '${JSON.stringify(ids)}', '${K1}')`
  sql(`select save_rsvp('2027-06-01', ${text(a)}, true, '${K1}'), save_season_goal('2027', ${text(a)}, 1, 'ppg', 8, '${K1}'), ${note("note")}, ${roster([b, c, d])};
    insert into prop_picks (game_id, pid, voter, pick, line, owner_hash) values ('g', ${text(b)}, ${text(a)}, 'over', 4.5, ${h});
    insert into bets (game_id, kind, key, voter, pick, owner_hash) values ('g', 'first', 'first', ${text(a)}, ${text(b)}, ${h});
    insert into poty_votes (bracket, match, pick, owner_hash) values ('b', 'r0m0', 'x', ${h})`)
  const flow = readFileSync(new URL("../.github/workflows/backup.yml", import.meta.url), "utf8")
  const lists = Object.fromEntries([...flow.matchAll(/get "(\w+)\?select=([^"&]+)/g)].map((m) => [m[1], m[2]]))
  const made = Object.fromEntries(Object.keys(KEYS).map((t) => [t, JSON.parse(sql(`select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select ${lists[t]} from ${t}) x`))]))
  build("again")
  for (const t of Object.keys(KEYS)) {
    try {
      sql(restoreSql(made, [t]), "again")
    } catch (e) {
      console.log("    ", String(e.stderr).split("\n")[0].slice(0, 200))
    }
    check(`${t}: every row back, of`, sql(`select count(*) from ${t}`, "again"), made[t].length)
  }
  const again = (q) => sql(`select ${q}`, "again")
  check("the player's phone can change its RSVP", again(`save_rsvp('2027-06-01', ${text(a)}, false, '${K1}')`), "t")
  check("another phone still cannot", again(`save_rsvp('2027-06-01', ${text(a)}, true, '${K2}')`), "f")
  check("the player's phone can change its goal", again(`save_season_goal('2027', ${text(a)}, 1, 'ppg', 9, '${K1}')`), "t")
  check("the player's phone can change its roster", again(roster([d, c, b])), "t")
  check("a new film note gets its own number", again(note("second")), "t")
  sql(restoreSql(made, ["rsvp_replies"]), "again")
  check("an answer changed since the backup is kept", sql(`select going from rsvp_replies where night = '2027-06-01' and player = ${text(a)}`, "again"), "f")
} finally {
  try {
    run("pg_ctl", ["-D", join(home, "data"), "-m", "fast", "stop"])
  } catch {
    /* never started */
  }
}
console.log(failed ? `${failed} failed` : "all passed", `(the practice database is in ${home})`)
process.exit(failed ? 1 : 0)
