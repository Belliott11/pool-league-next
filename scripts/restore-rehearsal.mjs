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
const FILES = ["schema", "history", "labels", "storage", "pickem", "predictions", "rsvp", "props", "poty", "goals", "filmNotes", "bets", "fantasy", "challenges", "awards", "alerts", "challengeNews", "ruleSuggestions", "rls-initplan"]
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
  const wipe = `update league_state set data = '{"games":[],"players":[]}'`
  const meant = "select set_config('app.league_replace', '1', true);"
  sql(`begin; ${meant} ${wipe}; commit`)
  sql(restoreSql(files, ["league_state"]))
  check("back after being emptied", sql("select jsonb_array_length(data->'games') from league_state"), games)
  check("the emptied copy is in the history", sql("select count(*) > 0 from league_state_history where game_count = 0"), "t")

  // The save guard (supabase/history.sql).
  const now = () => sql("select md5(data::text) from league_state")
  const was = now()
  const tries = (q, by = "") => {
    try {
      sql(`begin; ${by} ${q}; commit`)
      return "saved"
    } catch (e) {
      return String(e.stderr).match(/ERROR: +(.*)/)?.[1] ?? String(e.stderr)
    }
  }
  const undo = () => sql(`begin; ${meant} ${restoreSql(files, ["league_state"]).replace(/^(begin|commit);$/gm, "")} commit`)
  const set = (path, value) => `update league_state set data = jsonb_set(data, '{${path}}', ${value})`
  const list = (path, keep) => `(select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(data#>'{${path}}') with ordinality t(x, i) where ${keep})`
  const by = (page) => `select set_config('request.jwt.claims', '{"role":"authenticated"}', true), set_config('request.headers', '{"x-intel-page":"${page}"}', true);`
  check("a save that empties the league is refused", tries(wipe).startsWith("Not saved: it would remove "), true)
  check("so is one that loses two players", tries(set("players", list("players", "i > 2"))), "Not saved: it would remove 2 players from the shared copy.")
  const most = files.league_state[0].data.games.map((x, i) => [x.clipReviews?.length ?? 0, i]).sort((x, y) => y[0] - x[0])[0]
  check("and one that loses a game's clip reviews", tries(set(`games,${most[1]},clipReviews`, "'[]'")), `Not saved: it would remove ${most[0]} clip reviews from the shared copy.`)
  check("something that is not league data is refused", tries("update league_state set data = '{}'"), "Not saved: that is not league data.")
  check("the row cannot be deleted", tries("delete from league_state"), "The league data cannot be deleted.")
  check("a page from before the guard is told to reload", tries(set("x", "'1'"), by("")).includes("older version"), true)
  check("nothing changed through all of that", now() === was, true)
  check("an up to date page saves", tries(set("x", "'1'"), by("1")), "saved")
  check("an up to date page still cannot lose two players", tries(set("players", list("players", "i > 2")), by("1")).includes("2 players"), true)
  check("with the editor's say-so it can", tries(set("players", list("players", "i > 2")), `${by("1")} select set_config('request.headers', '{"x-intel-page":"1","x-league-replace":"1"}', true);`), "saved")
  undo()
  const copies = () => Number(sql("select count(*) from league_state_history"))
  let n = copies()
  check("one player can be deleted", tries(set("players", list("players", "i > 1")), by("1")), "saved")
  check("and a copy from just before is kept", copies(), n + 1)
  undo()
  n = copies()
  check("one game can be deleted", tries(set("games", list("games", "i > 1")), by("1")), "saved")
  check("and a copy is kept", copies(), n + 1)
  undo()
  check("a live game can be thrown away", tries(`${set("games", "data->'games' || '[{\"id\":\"l1\",\"liveInProgress\":true},{\"id\":\"l2\",\"test\":true}]'")}; ${set("games", list("games", "x->>'id' not in ('l1', 'l2')"))}`, by("1")), "saved")
  undo()
  sql("insert into league_state_history (data, version_at, saved_at) select '{}', now(), now() - (i || ' hours')::interval from generate_series(1, 2400) i")
  n = copies()
  tries(set("players", list("players", "i > 1")))
  check("old copies thin out to one a day", copies() < 330 && Number(sql("select count(distinct saved_at::date) from league_state_history")) >= 100, true)
  undo()

  // Made-up answers from a phone, backed up with the backup's own lists of columns, restored into a second database.
  const K1 = "phone-one-secret-key"
  const K2 = "phone-two-secret-key"
  const h = `encode(sha256(convert_to('${K1}', 'UTF8')), 'hex')`
  const [a, b, c, d] = files.league_state[0].data.players.map((p) => p.id)
  const g = files.league_state[0].data.games.find((x) => x.scoringEvents?.length)
  const note = (n) => `add_film_note(${text(g.id)}, ${text(g.scoringEvents[0].id)}, '${n}', ${text(a)}, '${K1}')`
  const week = sql("select (date_trunc('week', (now() at time zone 'America/New_York')::date) + interval '7 days')::date")
  const roster = (ids) => `save_fantasy_pick('${week}', ${text(a)}, '${JSON.stringify(ids)}', '${K1}')`
  // Challenges (supabase/challenges.sql): each rule, from two phones.
  const news = (e, to) => sql(`select count(*) from challenge_news where event = '${e}' and to_player = ${text(to)}`)
  // Next summer's, so the rules hold on any day of the year (one finishes on October 1).
  const send = (from, to, kind, k) => sql(`select send_challenge(to_char(now() + interval '1 year', 'YYYY'), ${text(from)}, ${text(to)}, '${kind}', '${k}')`)
  const answer = (act, k, kind = "ppg") => sql(`select answer_challenge((select id from challenges where kind = '${kind}' order by created_at desc limit 1), '${act}', '${k}')`)
  check("a challenge is sent", send(a, b, "ppg", K1), "ok")
  check("the other player is told", [news("sent", b), news("sent", a)], "1,0")
  check("the same one back the other way is refused", send(b, a, "ppg", K2), "same")
  check("so is a made-up number, yourself, and somebody unknown", [send(a, b, "x", K1), send(a, a, "apg", K1), send(a, "nobody", "apg", K1)], "no,no,no")
  check("the phone that sent it cannot accept it", answer("accept", K1), "f")
  check("the other phone cannot withdraw it", answer("withdraw", K2), "f")
  check("the other phone accepts", answer("accept", K2), "t")
  check("the sender is told, once", [news("accepted", a), news("accepted", b)], "1,0")
  check("it counts from that day", sql("select starts = ((now() at time zone 'America/New_York')::date)::text from challenges"), "t")
  check("it cannot be accepted twice", answer("accept", K2), "f")
  check("a third phone cannot end it", answer("end", "phone-three-secret-key"), "f")
  check("either of the two can end it", answer("end", K1), "t")
  check("and then it can be sent again", send(b, a, "ppg", K2), "ok")
  check("turned down", answer("decline", K1), "t")
  check("taken back", [send(a, c, "ts", K1), answer("withdraw", K1, "ts")], "ok,t")
  check("nothing left to answer, nothing to tell", news("sent", c), 0)
  sql(`update challenges set season = '2020' where kind = 'ppg' and status = 'declined'; update challenges set status = 'accepted' where season = '2020'`)
  check("a finished one cannot be called off", sql(`select answer_challenge((select id from challenges where season = '2020'), 'end', '${K2}')`), "f")
  sql("update challenges set status = 'declined' where season = '2020'")
  check("five going at once at most", ["ppg", "apg", "rpg", "wins", "stocks", "ts"].map((k) => send(a, d, k, K1)), "ok,ok,ok,ok,ok,full")
  check("a visitor cannot write the table", sql("grant usage on schema public to anon; grant all on public.challenges to anon; set role anon; update challenges set status = 'ended'; reset role; select count(*) from challenges where status = 'open'").split("\n").at(-1), 5)
  check("five told a day at most", [sql(`insert into challenges (season, from_player, to_player, kind, from_hash) select '2030', 'x' || i, ${text(d)}, 'ppg', 'h' from generate_series(1, 9) i; select count(*) from challenge_news where to_player = ${text(d)}`)], 5)
  sql("delete from challenges where season = '2030'")
  check("a visitor can read the news and not write it, nor see who leads", ["insert into challenge_news (challenge, event, to_player, by_player, kind, season) select id, 'passed', 'a', 'b', 'ppg', '2027' from challenges", "delete from challenge_news", "select * from challenge_leaders", "select count(*) from challenge_news"].map((q) => { try { sql(`set role anon; ${q}`); return "yes" } catch { return "no" } }), "no,no,no,yes")
  const push = (e, who, k) => sql(`select set_push_player('${e}', ${text(who)}, '${k}')`)
  sql(`select save_push_subscription('https://push.example/1', '${"p".repeat(60)}', '${"a".repeat(20)}', '${K1}')`)
  check("only the phone itself says whose it is, and only a real player", [push("https://push.example/1", a, K2), push("https://push.example/1", "nobody", K1), push("https://push.example/1", a, K1)], "f,f,t")
  check("and can take it back", [push("https://push.example/1", "", K1), sql("select player is null from push_subscriptions")], "t,t")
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
