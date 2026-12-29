-- Poolean Intel rule suggestions. Safe to run again.
--
-- A player who is not an editor suggests a rule change or asks what a rule means, from the Rules page here or in Poolean
-- (src/lib/ruleSuggestions.ts). Private: visitors cannot read the table. The phone that sent one sees its own through my_rule_suggestions
-- (owner_hash is the hash of the phone's private key, as with Pick'em) and can take it back while it is waiting; editors read and answer
-- all of them. A phone can send 10 a day, everyone together 100. It never touches the league data: an accepted one becomes a league rule
-- (ruleNotes) from the editor's own page.

create table if not exists public.rule_suggestions (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('change', 'question')),
  section     text check (length(section) <= 80),
  body        text not null check (length(body) between 1 and 400),
  author      text check (length(author) <= 80),
  owner_hash  text not null,
  status      text not null default 'open' check (status in ('open', 'added', 'answered', 'declined')),
  reply       text check (length(reply) <= 400),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists rule_suggestions_owner on public.rule_suggestions (owner_hash);

alter table public.rule_suggestions enable row level security;
revoke all on public.rule_suggestions from anon, authenticated;
grant select on public.rule_suggestions to authenticated;
grant update (status, reply, answered_at) on public.rule_suggestions to authenticated;

drop policy if exists "editors can read rule suggestions" on public.rule_suggestions;
create policy "editors can read rule suggestions" on public.rule_suggestions for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

drop policy if exists "editors can answer rule suggestions" on public.rule_suggestions;
create policy "editors can answer rule suggestions" on public.rule_suggestions for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

-- 'ok', 'limit' (too many today) or 'no' (not a valid suggestion).
create or replace function public.send_rule_suggestion(p_kind text, p_section text, p_body text, p_author text, p_key text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  h text;
  b text := btrim(coalesce(p_body, ''));
begin
  if length(coalesce(p_key, '')) < 16 or length(p_key) > 200 or coalesce(p_kind, '') not in ('change', 'question')
     or length(b) = 0 or length(b) > 400 or length(coalesce(p_section, '')) > 80 or length(coalesce(p_author, '')) > 80 then
    return 'no';
  end if;
  h := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if (select count(*) from public.rule_suggestions where owner_hash = h and created_at > now() - interval '1 day') >= 10
     or (select count(*) from public.rule_suggestions where created_at > now() - interval '1 day') >= 100 then
    return 'limit';
  end if;
  insert into public.rule_suggestions (kind, section, body, author, owner_hash)
    values (p_kind, nullif(btrim(p_section), ''), b, nullif(p_author, ''), h);
  return 'ok';
end;
$$;

create or replace function public.my_rule_suggestions(p_key text)
returns table (id bigint, kind text, section text, body text, author text, status text, reply text, created_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.kind, s.section, s.body, s.author, s.status, s.reply, s.created_at
  from public.rule_suggestions s
  where length(coalesce(p_key, '')) between 16 and 200 and s.owner_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
  order by s.created_at desc
  limit 20;
$$;

create or replace function public.take_back_rule_suggestion(p_id bigint, p_key text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n int;
begin
  if length(coalesce(p_key, '')) < 16 or length(p_key) > 200 then
    return false;
  end if;
  delete from public.rule_suggestions where id = p_id and status = 'open' and owner_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.send_rule_suggestion(text, text, text, text, text) from public;
revoke all on function public.my_rule_suggestions(text) from public;
revoke all on function public.take_back_rule_suggestion(bigint, text) from public;
grant execute on function public.send_rule_suggestion(text, text, text, text, text) to anon, authenticated;
grant execute on function public.my_rule_suggestions(text) to anon, authenticated;
grant execute on function public.take_back_rule_suggestion(bigint, text) to anon, authenticated;
