-- Poolean Intel weekly fantasy picks (src/lib/fantasy.ts). Safe to run again.
--
-- One row per week and voter: the ROSTER (3) players that voter picked. A week is its Monday ('YYYY-MM-DD'). Like Pick'em and bets, a row
-- belongs to the phone that made it (owner_hash is the hash of the phone's private key) and is made or changed only through
-- save_fantasy_pick, which checks: the week is a Monday, this week or next (New York days), not yet locked (no finished game that week
-- and no live game with a basket in, test games aside), three different players who exist, the voter is a player and not one of the
-- three. Salaries and the cap are worked out on the page from the league data, and a roster over the cap scores nothing there, so the
-- database never needs to trust a price. Everyone can read the picks. Nothing here touches the league data.

create table if not exists public.fantasy_picks (
  week       text not null,
  voter      text not null,
  players    jsonb not null,
  updated_at timestamptz not null default now(),
  owner_hash text not null,
  primary key (week, voter)
);

alter table public.fantasy_picks enable row level security;

drop policy if exists "anyone can read fantasy picks" on public.fantasy_picks;
create policy "anyone can read fantasy picks" on public.fantasy_picks for select to anon, authenticated using (true);

create or replace function public.save_fantasy_pick(p_week text, p_voter text, p_players jsonb, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d jsonb;
  wk date;
  today date := (now() at time zone 'America/New_York')::date;
  h text;
  n int;
begin
  if length(coalesce(p_secret, '')) < 16 or length(p_secret) > 200
     or length(coalesce(p_voter, '')) = 0 or length(p_voter) > 80
     or coalesce(p_week, '') !~ '^\d{4}-\d{2}-\d{2}$'
     or jsonb_typeof(p_players) <> 'array' or jsonb_array_length(p_players) <> 3 then
    return false;
  end if;
  wk := p_week::date;
  if extract(isodow from wk) <> 1 or wk + 6 < today or wk > today + 7 then
    return false;
  end if;
  select s.data into d from public.league_state s where s.id = 1;
  -- Locked at the week's first basket.
  if exists (select 1 from jsonb_array_elements(d->'games') x
             where coalesce(x->>'date', '') between p_week and (wk + 6)::text
               and not coalesce((x->>'test')::boolean, false)
               and (not coalesce((x->>'liveInProgress')::boolean, false)
                    or coalesce(jsonb_array_length(x->'liveScores'), 0) + coalesce(jsonb_array_length(x->'scorekeeperScores'), 0) > 0)) then
    return false;
  end if;
  if not exists (select 1 from jsonb_array_elements(d->'players') p where p->>'id' = p_voter)
     or (select count(distinct v) from jsonb_array_elements_text(p_players) v) <> 3
     or p_players ? p_voter
     or exists (select 1 from jsonb_array_elements(p_players) v
                where jsonb_typeof(v) <> 'string'
                   or not exists (select 1 from jsonb_array_elements(d->'players') p where p->>'id' = v #>> '{}')) then
    return false;
  end if;
  h := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  insert into public.fantasy_picks as f (week, voter, players, updated_at, owner_hash)
  values (p_week, p_voter, p_players, now(), h)
  on conflict (week, voter) do update
    set players = excluded.players, updated_at = now()
    where f.owner_hash = excluded.owner_hash;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.save_fantasy_pick(text, text, jsonb, text) from public;
grant execute on function public.save_fantasy_pick(text, text, jsonb, text) to anon, authenticated;
