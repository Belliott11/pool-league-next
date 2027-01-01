-- Poolean Intel bets: player props and live bets. Safe to run again.
--
-- Three kinds, one row per game, kind, key and voter (src/lib/bets.ts):
--   threes: over or under a player's made 3s (key = the player), before the game's first basket, never on yourself.
--   first:  who scores the first basket (key = 'first', pick = a player in the game), before the first basket.
--   live:   who wins from here (key = the game's basket count right now, pick = A or B), while the game is live.
--   future: a season-long bet (src/lib/futures.ts). key = mvp, best-player or dpoy with game_id 'season:<currentSeasonStartedAt>' and
--           pick = a player, once the season has a finished game; or key = title with game_id 'set:<open set id>' and pick = one of its
--           teams, once drafted. Never while a game is live (the odds would be a night behind). Priced at updated_at, so a change reprices.
-- Like Pick'em and prop_picks, a bet belongs to the phone that made it (owner_hash is the hash of the phone's private key) and is made or
-- changed only through cast_bet, which reads the league data to check the game is live, not a test, and (for props) has no basket yet,
-- and that a live bet's basket count is the game's count at that moment, so nobody can bet on a basket already scored. Everyone can read
-- the bets. Nothing here touches the league data, and the board scores every bet from the league data, not from anything a phone sent.

create table if not exists public.bets (
  game_id    text not null,
  kind       text not null check (kind in ('threes', 'first', 'live', 'future')),
  key        text not null,
  voter      text not null,
  pick       text not null,
  updated_at timestamptz not null default now(),
  owner_hash text not null,
  primary key (game_id, kind, key, voter)
);

alter table public.bets drop constraint if exists bets_kind_check;
alter table public.bets add constraint bets_kind_check check (kind in ('threes', 'first', 'live', 'future'));

alter table public.bets enable row level security;

drop policy if exists "anyone can read bets" on public.bets;
create policy "anyone can read bets" on public.bets for select to anon, authenticated using (true);

create or replace function public.cast_bet(p_game_id text, p_kind text, p_key text, p_voter text, p_pick text, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d jsonb;
  g jsonb;
  st jsonb;
  start text;
  baskets int;
  h text;
  n int;
begin
  if p_kind not in ('threes', 'first', 'live', 'future')
     or length(coalesce(p_secret, '')) < 16 or length(p_secret) > 200
     or length(coalesce(p_game_id, '')) = 0 or length(p_game_id) > 80
     or length(coalesce(p_key, '')) = 0 or length(p_key) > 80
     or length(coalesce(p_pick, '')) = 0 or length(p_pick) > 80
     or length(coalesce(p_voter, '')) = 0 or length(p_voter) > 80 then
    return false;
  end if;
  if p_kind = 'future' then
    select s.data into d from public.league_state s where s.id = 1;
    if exists (select 1 from jsonb_array_elements(d->'games') x
               where coalesce((x->>'liveInProgress')::boolean, false) and not coalesce((x->>'test')::boolean, false)) then
      return false;
    end if;
    if p_key in ('mvp', 'best-player', 'dpoy') then
      start := coalesce(d->>'currentSeasonStartedAt', '');
      -- A new summer starts by itself with its first game (src/lib/newSeason.ts), before an editor's next save writes it down.
      if p_game_id ~ '^season:[0-9]{4}-[0-9]{2}-[0-9]{2}$' and left(substr(p_game_id, 8), 4) > left(coalesce(nullif(start, ''),
           (select min(x->>'date') from jsonb_array_elements(d->'games') x where coalesce(x->>'date', '') <> '')), 4) then
        start := substr(p_game_id, 8);
      end if;
      if p_game_id <> 'season:' || start
         or not exists (select 1 from jsonb_array_elements(d->'games') x
                        where coalesce(x->>'date', '') >= start and coalesce(x->>'date', '') <> ''
                          and not coalesce((x->>'liveInProgress')::boolean, false) and not coalesce((x->>'test')::boolean, false))
         or not exists (select 1 from jsonb_array_elements(d->'players') p where p->>'id' = p_pick) then
        return false;
      end if;
    elsif p_key = 'title' then
      select x into st from jsonb_array_elements(d->'seasonTeamSets') with ordinality as t(x, i)
        where coalesce(x->>'to', '') = '' order by i desc limit 1;
      if st is null or coalesce((st->>'drafting')::boolean, false) or p_game_id <> 'set:' || (st->>'id')
         or not exists (select 1 from jsonb_array_elements(st->'teams') t where t->>'id' = p_pick) then
        return false;
      end if;
    else
      return false;
    end if;
  else
    select x into g from public.league_state s, jsonb_array_elements(s.data->'games') x
      where s.id = 1 and x->>'id' = p_game_id
        and coalesce((x->>'liveInProgress')::boolean, false)
        and not coalesce((x->>'test')::boolean, false)
      limit 1;
    if g is null then
      return false;
    end if;
    baskets := coalesce(jsonb_array_length(g->'liveScores'), 0) + coalesce(jsonb_array_length(g->'scorekeeperScores'), 0);
    if p_kind = 'threes' then
      if baskets > 0 or p_pick not in ('over', 'under') or p_voter = p_key or not ((g->'teamA') ? p_key or (g->'teamB') ? p_key) then
        return false;
      end if;
    elsif p_kind = 'first' then
      if baskets > 0 or p_key <> 'first' or not ((g->'teamA') ? p_pick or (g->'teamB') ? p_pick) then
        return false;
      end if;
    else
      if p_pick not in ('A', 'B') or p_key <> baskets::text then
        return false;
      end if;
    end if;
  end if;
  h := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  insert into public.bets as b (game_id, kind, key, voter, pick, updated_at, owner_hash)
  values (p_game_id, p_kind, p_key, p_voter, p_pick, now(), h)
  on conflict (game_id, kind, key, voter) do update
    set pick = excluded.pick, updated_at = now()
    where b.owner_hash = excluded.owner_hash;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.cast_bet(text, text, text, text, text, text) from public;
grant execute on function public.cast_bet(text, text, text, text, text, text) to anon, authenticated;
