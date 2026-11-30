-- Выполнить один раз в Supabase: SQL Editor → New query → вставить → Run
-- Можно в уже существующем проекте: создаётся отдельная таблица soile_players, остальные таблицы не трогаются.
create table if not exists public.soile_players (
  id text primary key,
  name text not null,
  emoji text,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.soile_players enable row level security;

drop policy if exists "soile read" on public.soile_players;
drop policy if exists "soile insert" on public.soile_players;
drop policy if exists "soile update" on public.soile_players;

create policy "soile read"   on public.soile_players for select using (true);
create policy "soile insert" on public.soile_players for insert with check (true);
create policy "soile update" on public.soile_players for update using (true) with check (true);

grant select, insert, update on public.soile_players to anon;
