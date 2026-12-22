-- Fase 2: festa com código, convidados, fila em tempo real e controles do anfitrião.
-- Rode no Supabase: SQL Editor -> New query -> colar o arquivo inteiro -> Run.
-- Pode rodar de novo sem problema.

-------------------------------------------------------------------------------
-- Tabelas
-------------------------------------------------------------------------------
create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  code text not null,                                   -- 4 letras, ex.: KX7P
  host_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'ended')),
  -- O que a TV está mostrando (para o celular do anfitrião saber se mostra "Pausar" ou "Continuar").
  player_state text not null default 'idle' check (player_state in ('idle', 'between', 'playing', 'paused')),
  -- Último comando enviado pelo celular do anfitrião para a TV.
  command text check (command in ('pause', 'resume', 'skip')),
  command_id uuid,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index if not exists parties_open_code on public.parties (code) where status = 'open';
create index if not exists parties_host on public.parties (host_id, status);

create table if not exists public.party_members (
  party_id uuid not null references public.parties (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id)
);

create table if not exists public.queue_items (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  singer_name text not null,
  youtube_id text not null,
  title text not null,
  artist text not null default '',
  thumbnail_url text,
  duration_seconds integer,
  source text not null default 'catalog' check (source in ('catalog', 'youtube')),
  status text not null default 'waiting'
    check (status in ('waiting', 'playing', 'done', 'skipped', 'error', 'removed')),
  sort_key double precision not null default extract(epoch from clock_timestamp()),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
-- A mesma música não se repete na mesma festa (a não ser que tenha sido tirada da fila).
create unique index if not exists queue_unique_song on public.queue_items (party_id, youtube_id) where status <> 'removed';
create index if not exists queue_party_status on public.queue_items (party_id, status, sort_key);

-------------------------------------------------------------------------------
-- Quem pode ver o quê
-------------------------------------------------------------------------------
create or replace function public.is_party_member(p_party uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.party_members m where m.party_id = p_party and m.user_id = (select auth.uid()))
      or exists (select 1 from public.parties p where p.id = p_party and p.host_id = (select auth.uid()));
$$;

alter table public.parties enable row level security;
alter table public.party_members enable row level security;
alter table public.queue_items enable row level security;

drop policy if exists "festa visivel para quem participa" on public.parties;
create policy "festa visivel para quem participa" on public.parties
  for select to authenticated using (host_id = (select auth.uid()) or public.is_party_member(id));

drop policy if exists "convidados visiveis para quem participa" on public.party_members;
create policy "convidados visiveis para quem participa" on public.party_members
  for select to authenticated using (public.is_party_member(party_id));

drop policy if exists "fila visivel para quem participa" on public.queue_items;
create policy "fila visivel para quem participa" on public.queue_items
  for select to authenticated using (public.is_party_member(party_id));
-- Nenhuma escrita direta: tudo passa pelas funções abaixo, que conferem as regras.

-------------------------------------------------------------------------------
-- Funções (as regras da festa moram aqui)
-- Erros usam códigos curtos; o app traduz para frases em português.
-------------------------------------------------------------------------------
create or replace function public._require_host(p_party uuid)
returns public.parties
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.parties;
begin
  select * into p from public.parties where id = p_party;
  if p.id is null then raise exception 'FESTA_NAO_ENCONTRADA'; end if;
  if p.host_id <> (select auth.uid()) then raise exception 'NAO_ANFITRIAO'; end if;
  return p;
end;
$$;
revoke all on function public._require_host(uuid) from public, anon, authenticated;

-- Abre a festa do anfitrião. p_new = true encerra a festa aberta e começa outra.
create or replace function public.open_party(p_new boolean default false)
returns public.parties
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  p public.parties;
  c text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sem O/0 e I/1, que confundem
begin
  if uid is null then raise exception 'SEM_LOGIN'; end if;

  if p_new then
    update public.parties set status = 'ended', ended_at = now(), player_state = 'idle'
     where host_id = uid and status = 'open';
  else
    select * into p from public.parties where host_id = uid and status = 'open' order by created_at desc limit 1;
    if p.id is not null then return p; end if;
  end if;

  loop
    c := '';
    for i in 1..4 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    begin
      insert into public.parties (code, host_id) values (c, uid) returning * into p;
      exit;
    exception when unique_violation then
      -- código já usado por outra festa aberta: sorteia outro
    end;
  end loop;

  insert into public.party_members (party_id, user_id, display_name)
  values (p.id, uid, coalesce((select display_name from public.profiles where id = uid), 'Anfitrião'))
  on conflict do nothing;
  return p;
end;
$$;

-- Convidado entra na festa pelo código.
create or replace function public.join_party(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  pid uuid;
  pname text;
begin
  if uid is null then raise exception 'SEM_LOGIN'; end if;
  select id into pid from public.parties where code = upper(trim(p_code)) and status = 'open';
  if pid is null then raise exception 'FESTA_NAO_ENCONTRADA'; end if;
  select display_name into pname from public.profiles where id = uid;
  insert into public.party_members (party_id, user_id, display_name)
  values (pid, uid, coalesce(pname, 'Convidado'))
  on conflict (party_id, user_id) do update set display_name = excluded.display_name;
  return pid;
end;
$$;

-- Coloca uma música na fila. Devolve a posição de quem pediu (1 = próximo).
create or replace function public.add_to_queue(
  p_party uuid,
  p_youtube_id text,
  p_title text,
  p_artist text,
  p_thumbnail_url text,
  p_duration_seconds integer,
  p_source text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  p public.parties;
  mine integer;
  pname text;
  new_item public.queue_items;
begin
  if uid is null then raise exception 'SEM_LOGIN'; end if;
  select * into p from public.parties where id = p_party;
  if p.id is null then raise exception 'FESTA_NAO_ENCONTRADA'; end if;
  if p.status <> 'open' then raise exception 'FESTA_ENCERRADA'; end if;
  if not public.is_party_member(p_party) then raise exception 'NAO_CONVIDADO'; end if;
  if p_youtube_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'MUSICA_INVALIDA'; end if;

  -- Uma pessoa por vez, para a regra de 2 músicas valer mesmo com toques repetidos.
  perform pg_advisory_xact_lock(hashtext(p_party::text || uid::text));

  select count(*) into mine from public.queue_items
   where party_id = p_party and user_id = uid and status in ('waiting', 'playing');
  if mine >= 2 then raise exception 'LIMITE_PESSOA'; end if;

  if exists (select 1 from public.queue_items
              where party_id = p_party and youtube_id = p_youtube_id and status <> 'removed') then
    raise exception 'MUSICA_REPETIDA';
  end if;

  select display_name into pname from public.party_members where party_id = p_party and user_id = uid;

  begin
    insert into public.queue_items
      (party_id, user_id, singer_name, youtube_id, title, artist, thumbnail_url, duration_seconds, source)
    values
      (p_party, uid, coalesce(pname, 'Convidado'), p_youtube_id, left(p_title, 200), left(coalesce(p_artist, ''), 200),
       p_thumbnail_url, p_duration_seconds, case when p_source = 'youtube' then 'youtube' else 'catalog' end)
    returning * into new_item;
  exception when unique_violation then
    raise exception 'MUSICA_REPETIDA';
  end;

  return (select count(*) from public.queue_items
           where party_id = p_party and status = 'waiting' and sort_key <= new_item.sort_key);
end;
$$;

-- Tira da fila (anfitrião, ou a própria pessoa que pediu). Só músicas que ainda não começaram.
create or replace function public.remove_from_queue(p_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  it public.queue_items;
begin
  select * into it from public.queue_items where id = p_item;
  if it.id is null then raise exception 'ITEM_NAO_ENCONTRADO'; end if;
  if it.user_id <> (select auth.uid()) then perform public._require_host(it.party_id); end if;
  update public.queue_items set status = 'removed', finished_at = now() where id = p_item and status = 'waiting';
end;
$$;

-- Sobe (p_dir = -1) ou desce (p_dir = 1) uma posição na fila. Só o anfitrião.
create or replace function public.move_in_queue(p_item uuid, p_dir integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  it public.queue_items;
  other public.queue_items;
begin
  select * into it from public.queue_items where id = p_item and status = 'waiting';
  if it.id is null then raise exception 'ITEM_NAO_ENCONTRADO'; end if;
  perform public._require_host(it.party_id);

  if p_dir < 0 then
    select * into other from public.queue_items
     where party_id = it.party_id and status = 'waiting' and sort_key < it.sort_key
     order by sort_key desc limit 1;
  else
    select * into other from public.queue_items
     where party_id = it.party_id and status = 'waiting' and sort_key > it.sort_key
     order by sort_key asc limit 1;
  end if;
  if other.id is null then return; end if; -- já está na ponta

  update public.queue_items set sort_key = other.sort_key where id = it.id;
  update public.queue_items set sort_key = it.sort_key where id = other.id;
end;
$$;

-- TV: começa a próxima música. Se alguma já estiver tocando, devolve ela (pode chamar duas vezes sem problema).
create or replace function public.start_next(p_party uuid)
returns public.queue_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.parties;
  it public.queue_items;
begin
  p := public._require_host(p_party);
  if p.status <> 'open' then raise exception 'FESTA_ENCERRADA'; end if;

  select * into it from public.queue_items where party_id = p_party and status = 'playing' limit 1;
  if it.id is not null then return it; end if;

  select * into it from public.queue_items
   where party_id = p_party and status = 'waiting'
   order by sort_key
   limit 1
   for update skip locked;
  if it.id is null then
    update public.parties set player_state = 'idle' where id = p_party;
    return null;
  end if;

  update public.queue_items set status = 'playing', started_at = now() where id = it.id returning * into it;
  update public.parties set player_state = 'playing' where id = p_party;
  if it.source = 'catalog' then
    update public.songs set play_count = play_count + 1 where youtube_id = it.youtube_id;
  end if;
  return it;
end;
$$;

-- TV: a música que estava tocando terminou ('done'), foi pulada ('skipped') ou deu erro ('error').
create or replace function public.finish_item(p_item uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  it public.queue_items;
begin
  if p_status not in ('done', 'skipped', 'error') then raise exception 'STATUS_INVALIDO'; end if;
  select * into it from public.queue_items where id = p_item;
  if it.id is null then raise exception 'ITEM_NAO_ENCONTRADO'; end if;
  perform public._require_host(it.party_id);
  update public.queue_items set status = p_status, finished_at = now() where id = p_item and status = 'playing';
  update public.parties set player_state = 'between' where id = it.party_id;
end;
$$;

-- TV: informa o que está mostrando.
create or replace function public.set_player_state(p_party uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_host(p_party);
  update public.parties set player_state = p_state where id = p_party and player_state is distinct from p_state;
end;
$$;

-- Celular do anfitrião: manda um comando para a TV (pausar, continuar, pular).
create or replace function public.send_command(p_party uuid, p_command text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_command not in ('pause', 'resume', 'skip') then raise exception 'COMANDO_INVALIDO'; end if;
  perform public._require_host(p_party);
  update public.parties set command = p_command, command_id = gen_random_uuid() where id = p_party;
end;
$$;

create or replace function public.end_party(p_party uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_host(p_party);
  update public.parties set status = 'ended', ended_at = now(), player_state = 'idle' where id = p_party;
  update public.queue_items set status = 'removed', finished_at = now() where party_id = p_party and status = 'waiting';
end;
$$;

-- Dados das festas somem depois de 7 dias (chamado pela atualização diária).
create or replace function public.cleanup_old_parties()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (delete from public.parties where created_at < now() - interval '7 days' returning 1)
  select count(*)::integer from gone;
$$;
revoke all on function public.cleanup_old_parties() from public, anon, authenticated;

-------------------------------------------------------------------------------
-- Tempo real: avisa os celulares e a TV quando a festa ou a fila mudam
-------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'parties') then
    alter publication supabase_realtime add table public.parties;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue_items') then
    alter publication supabase_realtime add table public.queue_items;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'party_members') then
    alter publication supabase_realtime add table public.party_members;
  end if;
end $$;
