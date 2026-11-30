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

-- ============================================================
-- Админка: удаление участников по паролю.
-- Пароль хранится только в виде хэша; без него удалить никого нельзя.
-- ============================================================
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.soile_admin (
  id int primary key default 1 check (id = 1),
  pin_hash text not null
);
alter table public.soile_admin enable row level security;  -- без политик: прочитать таблицу через API нельзя
revoke all on public.soile_admin from anon, authenticated;

create or replace function public.soile_is_admin(p_pin text) returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (select 1 from public.soile_admin where pin_hash = crypt(p_pin, pin_hash));
$$;

create or replace function public.soile_delete_player(p_pin text, p_id text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.soile_is_admin(p_pin) then
    raise exception 'Неверный пароль администратора';
  end if;
  delete from public.soile_players where id = p_id;
  return found;
end $$;

revoke all on function public.soile_is_admin(text) from public;
revoke all on function public.soile_delete_player(text, text) from public;
grant execute on function public.soile_is_admin(text) to anon, authenticated;
grant execute on function public.soile_delete_player(text, text) to anon, authenticated;

-- Пароль задаётся ОТДЕЛЬНЫМ запросом (не сохраняй его в файлах!):
-- insert into public.soile_admin (id, pin_hash)
-- values (1, extensions.crypt('ТВОЙ_ПАРОЛЬ', extensions.gen_salt('bf')))
-- on conflict (id) do update set pin_hash = excluded.pin_hash;
