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

-- ============================================================
-- Защита от накрутки (выполнить один раз):
-- 1) время сервера — приложение сверяет с ним часы телефона;
-- 2) проверка при каждой записи: не больше 5000 очков за день,
--    нет дней из будущего, старые дни (больше недели назад) не увеличиваются.
-- ============================================================
create or replace function public.soile_now() returns timestamptz
language sql stable as $$ select now() $$;
grant execute on function public.soile_now() to anon, authenticated;

create or replace function public.soile_guard() returns trigger
language plpgsql as $$
declare
  k text; v jsonb;
  today date := (now() at time zone 'Asia/Almaty')::date;
begin
  for k, v in select * from jsonb_each(coalesce(new.data->'days', '{}'::jsonb)) loop
    if k !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(v) <> 'number' then
      raise exception 'Неверный формат дня';
    end if;
    if k::date > today + 1 then
      raise exception 'День из будущего: %', k;
    end if;
    if (v #>> '{}')::numeric < 0 or (v #>> '{}')::numeric > 5000 then
      raise exception 'Слишком много очков за день: %', k;
    end if;
    if tg_op = 'UPDATE' and k::date < today - 7
       and (v #>> '{}')::numeric > coalesce((old.data->'days'->>k)::numeric, 0) then
      raise exception 'Нельзя менять старые дни: %', k;
    end if;
  end loop;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists soile_guard on public.soile_players;
create trigger soile_guard before insert or update on public.soile_players
  for each row execute function public.soile_guard();
