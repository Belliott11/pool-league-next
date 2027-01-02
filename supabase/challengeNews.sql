-- Challenge alerts (asked 2027-01-02): somebody challenged you, accepted yours, or passed you. Run after challenges.sql and alerts.sql.
-- Safe to run again.
--
-- challenge_news: one row per thing to tell one player, holding ids and fixed words' keys only, never text anybody typed. The trigger below
-- writes 'sent' and 'accepted'; the challenge-alerts function writes 'passed' (see there). Two senders read it: challenge-alerts pushes each row once to
-- the phones of that player with Intel's alerts on (pushed_at), and Poolean's server reads new rows for the app (web/pb_hooks/challenge_alerts.js
-- there). Everyone can read it, as they can the challenges; nobody can write it.
-- challenge_leaders: who was last seen in front of each running challenge, so a change can be told from the same thing seen again.

create table if not exists public.challenge_news (
  id          bigint generated always as identity primary key,
  challenge   uuid not null references public.challenges (id) on delete cascade,
  event       text not null check (event in ('sent', 'accepted', 'passed')),
  to_player   text not null,
  by_player   text not null,
  kind        text not null,
  season      text not null,
  created_at  timestamptz not null default now(),
  pushed_at   timestamptz
);
create index if not exists challenge_news_created on public.challenge_news (created_at);
create index if not exists challenge_news_challenge on public.challenge_news (challenge);
alter table public.challenge_news enable row level security;
drop policy if exists "anyone can read challenge news" on public.challenge_news;
create policy "anyone can read challenge news" on public.challenge_news for select to anon, authenticated using (true);
revoke all on public.challenge_news from anon, authenticated;
grant select on public.challenge_news to anon, authenticated;

create table if not exists public.challenge_leaders (
  challenge uuid primary key references public.challenges (id) on delete cascade,
  leader    text not null,
  at        timestamptz not null default now()
);
alter table public.challenge_leaders enable row level security;
revoke all on public.challenge_leaders from anon, authenticated;

-- Whose phone this is, for alerts about one player. Set by the phone that owns the push address; '' clears it.
alter table public.push_subscriptions add column if not exists player text;
create or replace function public.set_push_player(p_endpoint text, p_player text, p_key text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n int;
begin
  if coalesce(p_player, '') <> '' and not exists (
    select 1 from public.league_state s, jsonb_array_elements(s.data->'players') p where s.id = 1 and p->>'id' = p_player) then
    return false;
  end if;
  update public.push_subscriptions set player = nullif(p_player, '')
  where endpoint = p_endpoint and owner_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.set_push_player(text, text, text) from public;
grant execute on function public.set_push_player(text, text, text) to anon, authenticated;

create or replace function public.challenge_news_rows()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- An alert problem must never stop a challenge from saving.
  begin
    if tg_op = 'UPDATE' and old.status = 'open' and new.status in ('withdrawn', 'declined') then
      delete from public.challenge_news n where n.challenge = new.id and n.event = 'sent'; -- nothing left to answer
      return new;
    end if;
    -- At most five challenges a day are told to one player, since anyone can send one.
    -- A row put back from a backup is not news.
    if tg_op = 'INSERT' and new.status = 'open' and new.created_at > now() - interval '10 minutes' and (select count(*) from public.challenge_news n where n.to_player = new.to_player and n.event = 'sent' and n.created_at > now() - interval '1 day') < 5 then
      insert into public.challenge_news (challenge, event, to_player, by_player, kind, season) values (new.id, 'sent', new.to_player, new.from_player, new.kind, new.season);
    elsif tg_op = 'UPDATE' and old.status = 'open' and new.status = 'accepted' then
      insert into public.challenge_news (challenge, event, to_player, by_player, kind, season) values (new.id, 'accepted', new.from_player, new.to_player, new.kind, new.season);
    else
      return new;
    end if;
    perform net.http_post(
      url := 'https://cthhlwvhmpvthpkivwps.supabase.co/functions/v1/challenge-alerts',
      body := '{"news": true}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke all on function public.challenge_news_rows() from public, anon, authenticated;
drop trigger if exists challenge_news on public.challenges;
create trigger challenge_news after insert or update of status on public.challenges
for each row execute function public.challenge_news_rows();
