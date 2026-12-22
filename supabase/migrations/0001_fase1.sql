-- Fase 1: contas, catálogo de músicas, cache da busca no YouTube e controle da cota.
-- Rode este arquivo inteiro no Supabase: SQL Editor -> New query -> colar -> Run.
-- Pode rodar de novo sem problema (é idempotente).

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent() não é "immutable", então não pode ir em índice nem coluna gerada.
-- Este invólucro fixa o dicionário e pode ser usado nos dois.
create or replace function public.f_unaccent(text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, $1)
$$;

create or replace function public.normalize_search(text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select trim(regexp_replace(lower(public.f_unaccent($1)), '[^a-z0-9]+', ' ', 'g'))
$$;

-------------------------------------------------------------------------------
-- Contas: perfil público de cada pessoa (o login fica em auth.users)
-------------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "perfis visiveis para quem esta logado" on public.profiles;
create policy "perfis visiveis para quem esta logado"
  on public.profiles for select to authenticated using (true);

drop policy if exists "cada um edita o proprio perfil" on public.profiles;
create policy "cada um edita o proprio perfil"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Cria o perfil automaticamente quando a conta é criada (nome vem do cadastro).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-------------------------------------------------------------------------------
-- Catálogo
-------------------------------------------------------------------------------
create table if not exists public.songs (
  id bigint generated always as identity primary key,
  youtube_id text not null unique,
  channel_id text not null,
  raw_title text not null,
  artist text not null default '',
  title text not null,
  thumbnail_url text,
  duration_seconds integer,
  view_count bigint not null default 0,
  play_count integer not null default 0,
  search_text text generated always as (public.normalize_search(artist || ' ' || title)) stored,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists songs_search_trgm on public.songs using gin (search_text extensions.gin_trgm_ops);
create index if not exists songs_channel on public.songs (channel_id);
create index if not exists songs_popular on public.songs (play_count desc, view_count desc);

alter table public.songs enable row level security;
drop policy if exists "catalogo publico" on public.songs;
create policy "catalogo publico" on public.songs for select to anon, authenticated using (true);
-- Escrita só pelo servidor (chave secreta ignora RLS).

-- Situação de cada canal na importação (para atualizar um por vez, sem estourar o tempo).
create table if not exists public.catalog_channels (
  config_key text primary key,       -- o ID ou o @nome escrito em config/channels.ts
  channel_id text,
  title text,
  video_count integer not null default 0,
  last_synced_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table public.catalog_channels enable row level security;

-- Busca tolerante: sem acento, com erro de digitação, por artista ou música.
create or replace function public.search_songs(q text, max_results integer default 30)
returns setof public.songs
language sql
stable
set search_path = public, extensions
as $$
  with term as (select public.normalize_search(q) as t)
  select s.*
  from public.songs s, term
  where term.t <> ''
    and (
      s.search_text like '%' || term.t || '%'
      or word_similarity(term.t, s.search_text) >= 0.45   -- tolera erro de digitação
    )
  order by
    (s.search_text like term.t || '%') desc,
    (s.search_text like '%' || term.t || '%') desc,
    word_similarity(term.t, s.search_text) desc,
    s.play_count desc,
    s.view_count desc
  limit least(greatest(max_results, 1), 50);
$$;

grant execute on function public.search_songs(text, integer) to anon, authenticated;

-------------------------------------------------------------------------------
-- Busca extra no YouTube: cache e cota diária (só o servidor acessa)
-------------------------------------------------------------------------------
create table if not exists public.search_cache (
  query text primary key,
  results jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.search_cache enable row level security;

create table if not exists public.youtube_quota (
  day date primary key,          -- dia no fuso do Pacífico (quando o Google zera a cota)
  units_used integer not null default 0
);
alter table public.youtube_quota enable row level security;

-- Reserva unidades da cota de forma atômica. Devolve false se passaria do limite.
create or replace function public.reserve_youtube_quota(units integer, daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  used integer;
begin
  insert into public.youtube_quota (day, units_used) values (today, 0)
  on conflict (day) do nothing;

  update public.youtube_quota
     set units_used = units_used + units
   where day = today and units_used + units <= daily_limit
  returning units_used into used;

  return used is not null;
end;
$$;

revoke all on function public.reserve_youtube_quota(integer, integer) from public, anon, authenticated;

-- Soma 1 em play_count quando a música toca na TV.
create or replace function public.increment_play_count(song_youtube_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.songs set play_count = play_count + 1 where youtube_id = song_youtube_id;
$$;

revoke all on function public.increment_play_count(text) from public, anon;
grant execute on function public.increment_play_count(text) to authenticated;
