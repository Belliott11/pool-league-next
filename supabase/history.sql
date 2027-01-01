-- Poolean Intel version history. Run this once in the Supabase SQL editor (safe to run again).
--
-- Every save overwrites the one shared row, so a bad publish or an accidental delete would otherwise be
-- permanent. This keeps snapshots of the data as it was before a save, so an editor can restore one from
-- the account menu ("Past versions"). A snapshot is taken at most every 30 minutes, and always when a
-- save removes something or changes three or more games. The newest 200 are kept, and one a day for a year.
--
-- The save guard (asked 2027-01-01, after an old copy on a phone wiped 117 clip reviews and two players): the
-- same trigger refuses a save that removes a lot at once, one from a page too old to be safe, and one that is
-- not league data, and the row cannot be deleted. The page's "Save mine anyway" sends the header x-league-replace: 1;
-- in SQL, run  select set_config('app.league_replace', '1', true);  first in the same transaction.

create table if not exists public.league_state_history (
  id           bigint generated always as identity primary key,
  data         jsonb not null,
  version_at   timestamptz not null,
  saved_at     timestamptz not null default now(),
  game_count   int not null default 0,
  player_count int not null default 0
);

alter table public.league_state_history enable row level security;

-- Only editors can see or add history. Nobody can edit or delete it through the API.
drop policy if exists "editors can read history" on public.league_state_history;
create policy "editors can read history"
  on public.league_state_history for select
  to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "editors can add history" on public.league_state_history;
create policy "editors can add history"
  on public.league_state_history for insert
  to authenticated
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- What a save takes away, counted by id: {"players": 2, "games": 0, "reviews": 117, "rules": 2, "plays": 0, "other": 0, "changed": 9}.
-- Reviews and plays are counted only in games that are still there; a game still being played or a test game does not count, so it can be
-- thrown away. `changed` is how many games read differently.
create or replace function public.league_state_removed(was jsonb, becomes jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  with
  og as (select g->>'id' id, g from jsonb_array_elements(case when jsonb_typeof(was->'games') = 'array' then was->'games' else '[]' end) g),
  ng as (select g->>'id' id, g from jsonb_array_elements(case when jsonb_typeof(becomes->'games') = 'array' then becomes->'games' else '[]' end) g),
  both_ as (select o.id, o.g o, n.g n from og o join ng n on n.id = o.id),
  lists(kind, was_, now_) as (
    select 'players', was->'players', becomes->'players'
    union all select 'rules', was->'ruleNotes', becomes->'ruleNotes'
    union all select 'other', was->k, becomes->k from unnest(array['ruleTrials', 'awardBallots', 'playOfYear', 'seasonTeamSets', 'masterVideos']) k
    union all select 'plays', b.o->k, b.n->k from both_ b, unnest(array['scoringEvents', 'turnoverEvents', 'stealEvents', 'foulEvents']) k
    union all select 'reviews', b.o->'clipReviews', b.n->'clipReviews' from both_ b
  ),
  gone as (
    select l.kind, count(*) n
    from lists l, jsonb_array_elements(case when jsonb_typeof(l.was_) = 'array' then l.was_ else '[]' end) e
    where coalesce(e->>'id', e->>'key') is not null
      and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(l.now_) = 'array' then l.now_ else '[]' end) x
                      where coalesce(x->>'id', x->>'key') = coalesce(e->>'id', e->>'key'))
    group by 1
  )
  select jsonb_build_object(
    'games', (select count(*) from og o where not exists (select 1 from ng n where n.id = o.id)
              and coalesce(o.g->>'liveInProgress', 'false') <> 'true' and coalesce(o.g->>'test', 'false') <> 'true'),
    'players', coalesce((select n from gone where kind = 'players'), 0),
    'reviews', coalesce((select n from gone where kind = 'reviews'), 0),
    'rules', coalesce((select n from gone where kind = 'rules'), 0),
    'plays', coalesce((select n from gone where kind = 'plays'), 0),
    'other', coalesce((select n from gone where kind = 'other'), 0),
    'changed', (select count(*) from both_ where o is distinct from n))
$$;

-- "2 players, 117 clip reviews", or null when that is not a lot: one thing at a time is an ordinary delete.
create or replace function public.league_state_too_much(r jsonb) returns text
language sql
immutable
set search_path = ''
as $$
  select string_agg(n || ' ' || case when n = 1 then one else many end, ', ' order by i)
  from (values (1, 'games', 'game', 'games'), (2, 'players', 'player', 'players'), (3, 'reviews', 'clip review', 'clip reviews'),
               (4, 'plays', 'logged play', 'logged plays'), (5, 'rules', 'league rule', 'league rules')) t(i, k, one, many),
       lateral (select (r->>t.k)::int n) c
  where n > 0
    and ((r->>'games')::int >= 2 or (r->>'players')::int >= 2 or (r->>'reviews')::int >= 5 or (r->>'plays')::int >= 10 or (r->>'rules')::int >= 3)
$$;

create or replace function public.snapshot_league_state() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  min_page constant int := 1; -- PAGE_VERSION in src/lib/cloud.ts: raise both to shut out pages with a saving bug
  last_at timestamptz;
  old_games int;
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  meant boolean := coalesce(headers->>'x-league-replace', '') = '1' or coalesce(current_setting('app.league_replace', true), '') = '1';
  page int := coalesce(nullif(left(regexp_replace(coalesce(headers->>'x-intel-page', ''), '\D', '', 'g'), 6), ''), '0')::int;
  gone jsonb;
  lost text;
begin
  if tg_op = 'DELETE' then
    if meant then return old; end if;
    raise exception 'The league data cannot be deleted.' using errcode = 'LG001';
  end if;
  if jsonb_typeof(new.data->'games') is distinct from 'array' or jsonb_typeof(new.data->'players') is distinct from 'array' then
    raise exception 'Not saved: that is not league data.' using errcode = 'LG001';
  end if;
  if old.data = new.data then return new; end if;
  -- Editors' pages only; the scorekeeper and draft functions run as the service role.
  if claims->>'role' = 'authenticated' and page < min_page then
    raise exception 'Not saved: this page is an older version of the site. Reload it to send your edits.' using errcode = 'LG002';
  end if;
  gone := public.league_state_removed(old.data, new.data);
  lost := public.league_state_too_much(gone);
  if lost is not null and not meant then
    raise exception 'Not saved: it would remove % from the shared copy.', lost using errcode = 'LG001';
  end if;
  old_games := coalesce(jsonb_array_length(old.data -> 'games'), 0);
  select max(saved_at) into last_at from public.league_state_history;
  if last_at is null or last_at < now() - interval '30 minutes' or jsonb_array_length(new.data -> 'games') < old_games
     or (gone->>'changed')::int >= 3
     or (gone->>'games')::int + (gone->>'players')::int + (gone->>'reviews')::int + (gone->>'rules')::int + (gone->>'other')::int > 0
     or (gone->>'plays')::int >= 10 then
    insert into public.league_state_history (data, version_at, game_count, player_count)
    values (old.data, old.updated_at, old_games, coalesce(jsonb_array_length(old.data -> 'players'), 0));
    delete from public.league_state_history
      where id not in (select id from public.league_state_history order by id desc limit 200)
        and id not in (select distinct on (saved_at::date) id from public.league_state_history
                       where saved_at > now() - interval '1 year' order by saved_at::date, id);
  end if;
  return new;
end;
$$;

-- Trigger functions: the triggers fire without these grants, and nobody needs to call them through the API.
revoke execute on function public.snapshot_league_state() from public, anon, authenticated;
revoke execute on function public.league_state_removed(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.league_state_too_much(jsonb) from public, anon, authenticated;

drop trigger if exists league_state_snapshot on public.league_state;
create trigger league_state_snapshot
  before update on public.league_state
  for each row execute function public.snapshot_league_state();
drop trigger if exists league_state_keep on public.league_state;
create trigger league_state_keep
  before delete on public.league_state
  for each row execute function public.snapshot_league_state();
