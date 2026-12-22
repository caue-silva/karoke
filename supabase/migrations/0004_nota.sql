-- Fase 3: nota pelo microfone do celular de quem canta.
-- Rode no Supabase: SQL Editor -> New query -> colar o arquivo inteiro -> Run.
-- Pode rodar de novo sem problema.

alter table public.queue_items add column if not exists mic_on boolean not null default false;
alter table public.queue_items add column if not exists score smallint check (score between 0 and 100);
alter table public.queue_items add column if not exists score_detail jsonb;
alter table public.queue_items add column if not exists scored_at timestamptz;

-- Celular de quem canta: avisa a TV que o microfone está ligado (ela espera a nota no fim).
create or replace function public.set_mic(p_item uuid, p_on boolean default true)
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
  if it.user_id is distinct from (select auth.uid()) then raise exception 'NAO_E_SUA_VEZ'; end if;
  if it.status <> 'playing' then raise exception 'NAO_E_SUA_VEZ'; end if;
  update public.queue_items set mic_on = p_on where id = p_item;
end;
$$;

-- Celular de quem canta: envia a nota depois que a TV avisa que a música terminou.
-- p_score vazio = microfone ligado, mas quase sem voz: a TV para de esperar e mostra "Cantou de coração!".
create or replace function public.submit_score(p_item uuid, p_score integer, p_detail jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  it public.queue_items;
begin
  select * into it from public.queue_items where id = p_item for update;
  if it.id is null then raise exception 'ITEM_NAO_ENCONTRADO'; end if;
  if it.user_id is distinct from (select auth.uid()) then raise exception 'NAO_E_SUA_VEZ'; end if;
  if it.scored_at is not null then return; end if; -- já enviada (o celular pode tentar de novo)
  if not it.mic_on or it.status not in ('done', 'skipped')
     or it.finished_at < now() - interval '15 minutes' then
    raise exception 'NOTA_FORA_DE_HORA';
  end if;
  if p_score is not null and (p_score < 0 or p_score > 100) then raise exception 'NOTA_INVALIDA'; end if;
  -- Pulada antes da metade não vale nota.
  if it.status = 'skipped'
     and extract(epoch from it.finished_at - it.started_at) < coalesce(it.duration_seconds, 0) * 0.5 then
    raise exception 'MUSICA_CURTA';
  end if;
  update public.queue_items
     set score = p_score, score_detail = p_detail, scored_at = now()
   where id = p_item;
end;
$$;

revoke all on function public.set_mic(uuid, boolean) from public, anon;
revoke all on function public.submit_score(uuid, integer, jsonb) from public, anon;
grant execute on function public.set_mic(uuid, boolean) to authenticated;
grant execute on function public.submit_score(uuid, integer, jsonb) to authenticated;

-- Correção: ao encerrar a festa, nenhuma música fica marcada como "tocando" ou "esperando".
create or replace function public._close_party_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.queue_items
     set status = case when status = 'playing' then 'skipped' else 'removed' end, finished_at = now()
   where party_id = new.id and status in ('playing', 'waiting');
  return new;
end;
$$;
drop trigger if exists close_party_items on public.parties;
create trigger close_party_items
  after update of status on public.parties
  for each row when (new.status = 'ended' and old.status <> 'ended')
  execute function public._close_party_items();

update public.queue_items q
   set status = case when q.status = 'playing' then 'skipped' else 'removed' end, finished_at = now()
  from public.parties p
 where p.id = q.party_id and p.status = 'ended' and q.status in ('playing', 'waiting');
