-- Challenges between two players (src/lib/challengeCore.ts). Safe to run again.
--
-- One row per challenge: who sent it, to whom, and on which number ("more points a game than you this summer"). The score is never saved;
-- both sites work it out from the league data. Like Pick'em, each side belongs to the phone that acted for it: from_hash is the hash of
-- the sender's private key, to_hash the answerer's. Rows are made and changed only through the two functions below, which check that both
-- players exist, that the same two do not already have that one going, and that only the other side's phone answers. Everyone can read
-- them. The kinds must match CHALLENGES in challengeCore.ts (challenges.test.ts checks). Nothing here touches the league data.

create table if not exists public.challenges (
  id          uuid primary key default gen_random_uuid(),
  season      text not null,
  from_player text not null,
  to_player   text not null,
  kind        text not null,
  status      text not null default 'open' check (status in ('open', 'accepted', 'declined', 'withdrawn', 'ended')),
  starts      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  from_hash   text not null,
  to_hash     text
);

create unique index if not exists challenges_one_going on public.challenges
  (season, least(from_player, to_player), greatest(from_player, to_player), kind) where status in ('open', 'accepted');

alter table public.challenges enable row level security;

drop policy if exists "anyone can read challenges" on public.challenges;
create policy "anyone can read challenges" on public.challenges for select to anon, authenticated using (true);

-- Returns 'ok', 'same' (those two already have it going), 'full' (five going for the sender) or 'no'.
create or replace function public.send_challenge(p_season text, p_from text, p_to text, p_kind text, p_secret text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d jsonb;
  h text;
  yr int := extract(year from (now() at time zone 'America/New_York'))::int;
begin
  if length(coalesce(p_secret, '')) < 16 or length(p_secret) > 200
     or coalesce(p_season, '') not in (yr::text, (yr + 1)::text)
     or coalesce(p_from, '') = '' or coalesce(p_to, '') = '' or p_from = p_to
     or coalesce(p_kind, '') not in ('ppg', 'threes', 'gamePts', 'ts', 'threePct', 'apg', 'tovpg', 'rpg', 'stocks', 'stopsPg', 'twoWay', 'wins', 'winPct') then
    return 'no';
  end if;
  select s.data into d from public.league_state s where s.id = 1;
  if (select count(*) from jsonb_array_elements(d->'players') p where p->>'id' in (p_from, p_to)) <> 2 then
    return 'no';
  end if;
  h := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  if (select count(*) from public.challenges c where c.from_hash = h and c.created_at > now() - interval '1 day') >= 20 then
    return 'no';
  end if;
  if (select count(*) from public.challenges c where c.season = p_season and c.from_player = p_from and c.status in ('open', 'accepted')) >= 5 then
    return 'full';
  end if;
  insert into public.challenges (season, from_player, to_player, kind, from_hash) values (p_season, p_from, p_to, p_kind, h);
  return 'ok';
exception when unique_violation then
  return 'same';
end;
$$;

-- p_action: 'accept' or 'decline' an open one (the other side's phone, never the one that sent it), 'withdraw' an open one (the phone that
-- sent it), 'end' one that is on (either side's phone). True when it changed.
create or replace function public.answer_challenge(p_id uuid, p_action text, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  h text;
  n int;
begin
  if length(coalesce(p_secret, '')) < 16 or length(p_secret) > 200 then
    return false;
  end if;
  h := encode(sha256(convert_to(p_secret, 'UTF8')), 'hex');
  if p_action in ('accept', 'decline') then
    update public.challenges c
      set status = case p_action when 'accept' then 'accepted' else 'declined' end, to_hash = h, updated_at = now(),
          starts = case p_action when 'accept' then ((now() at time zone 'America/New_York')::date)::text end
      where c.id = p_id and c.status = 'open' and c.from_hash <> h;
  elsif p_action = 'withdraw' then
    update public.challenges c set status = 'withdrawn', updated_at = now() where c.id = p_id and c.status = 'open' and c.from_hash = h;
  elsif p_action = 'end' then
    -- Not once it has finished (October 1, `finishes` in challengeCore.ts), so nobody calls off a loss.
    update public.challenges c set status = 'ended', updated_at = now() where c.id = p_id and c.status = 'accepted' and h in (c.from_hash, c.to_hash)
      and (now() at time zone 'America/New_York')::date < (c.season || '-10-01')::date;
  else
    return false;
  end if;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.send_challenge(text, text, text, text, text) from public;
revoke all on function public.answer_challenge(uuid, text, text) from public;
grant execute on function public.send_challenge(text, text, text, text, text) to anon, authenticated;
grant execute on function public.answer_challenge(uuid, text, text) to anon, authenticated;
