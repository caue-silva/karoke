-- Contatos: autorização para receber novidades por e-mail e contagem de festas.
-- Rode no Supabase: SQL Editor -> New query -> colar o arquivo inteiro -> Run.
-- Pode rodar de novo sem problema.

-------------------------------------------------------------------------------
-- Autorização (cada pessoa só vê a própria; ninguém grava direto na tabela)
-------------------------------------------------------------------------------
create table if not exists public.news_consent (
  user_id uuid primary key references auth.users (id) on delete cascade,
  accepted boolean not null,
  -- O que a pessoa leu ao aceitar, e quando: é a prova da autorização.
  consent_text text not null,
  accepted_at timestamptz,
  revoked_at timestamptz
);
alter table public.news_consent enable row level security;
drop policy if exists "cada um ve a propria autorizacao" on public.news_consent;
create policy "cada um ve a propria autorizacao" on public.news_consent
  for select to authenticated using (user_id = (select auth.uid()));

-- Marcou a opção no cadastro: guarda a autorização junto com a conta nova.
create or replace function public.handle_new_user_news()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ->> 'news' = 'yes' then
    insert into public.news_consent (user_id, accepted, consent_text, accepted_at)
    values (new.id, true, 'Quero receber novidades por e-mail', now())
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_news on auth.users;
create trigger on_auth_user_created_news
  after insert on auth.users
  for each row execute function public.handle_new_user_news();

-- Tela "Minha conta": aceitar ou parar de receber.
create or replace function public.set_news(p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'SEM_LOGIN'; end if;
  if p_accept then
    insert into public.news_consent (user_id, accepted, consent_text, accepted_at)
    values (uid, true, 'Quero receber novidades por e-mail', now())
    on conflict (user_id) do update
      set accepted = true, consent_text = excluded.consent_text, accepted_at = now(), revoked_at = null
      where not public.news_consent.accepted;
  else
    update public.news_consent set accepted = false, revoked_at = now() where user_id = uid and accepted;
  end if;
end;
$$;
revoke all on function public.set_news(boolean) from public, anon;
grant execute on function public.set_news(boolean) to authenticated;

-------------------------------------------------------------------------------
-- Contagem de festas (continua depois que a festa é apagada, em 7 dias)
-------------------------------------------------------------------------------
create table if not exists public.party_counts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hosted integer not null default 0,
  joined integer not null default 0
);
alter table public.party_counts enable row level security; -- sem regra de leitura: só você vê, no painel

create or replace function public.count_party_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_host boolean := exists (select 1 from public.parties p where p.id = new.party_id and p.host_id = new.user_id);
begin
  insert into public.party_counts as c (user_id, hosted, joined)
  values (new.user_id, is_host::integer, (not is_host)::integer)
  on conflict (user_id) do update set hosted = c.hosted + excluded.hosted, joined = c.joined + excluded.joined;
  return new;
end;
$$;
drop trigger if exists count_party_member on public.party_members;
create trigger count_party_member
  after insert on public.party_members
  for each row execute function public.count_party_member();

-- Festas que já existiam antes desta atualização.
insert into public.party_counts (user_id, hosted, joined)
select m.user_id,
       count(*) filter (where p.host_id = m.user_id),
       count(*) filter (where p.host_id <> m.user_id)
  from public.party_members m
  join public.parties p on p.id = m.party_id
 group by m.user_id
on conflict (user_id) do nothing;

-------------------------------------------------------------------------------
-- Listas para você consultar no painel do Supabase. O app não tem acesso a elas.
-------------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace view private.contatos as
select coalesce(pr.display_name, '') as nome,
       u.email::text as email,
       u.created_at as cadastro,
       coalesce(c.hosted, 0) as festas_como_anfitriao,
       coalesce(c.joined, 0) as festas_como_convidado,
       coalesce(n.accepted, false) as aceita_novidades,
       n.accepted_at as aceitou_em,
       n.revoked_at as parou_em
  from auth.users u
  left join public.profiles pr on pr.id = u.id
  left join public.party_counts c on c.user_id = u.id
  left join public.news_consent n on n.user_id = u.id;

-- Use esta para enviar mensagens: só tem quem autorizou.
create or replace view private.contatos_autorizados as
select nome, email, festas_como_anfitriao, festas_como_convidado, aceitou_em
  from private.contatos
 where aceita_novidades;

revoke all on all tables in schema private from public, anon, authenticated;
