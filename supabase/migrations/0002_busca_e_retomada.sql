-- Fase 1, ajuste 2:
--  * a atualização do catálogo continua de onde parou (canais grandes não cabem numa rodada só)
--  * a busca põe primeiro quem bate exatamente com o nome do artista ou da música
-- Rode no Supabase: SQL Editor -> New query -> colar -> Run. Pode rodar de novo sem problema.

alter table public.catalog_channels add column if not exists resume_token text;
alter table public.catalog_channels add column if not exists run_started_at timestamptz;
alter table public.catalog_channels add column if not exists run_checked integer not null default 0;
alter table public.catalog_channels add column if not exists run_kept integer not null default 0;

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
    (public.normalize_search(s.artist) = term.t or public.normalize_search(s.title) = term.t) desc,
    (s.search_text ~ ('(^| )' || term.t || '( |$)')) desc,   -- palavra inteira
    (s.search_text like '%' || term.t || '%') desc,
    word_similarity(term.t, s.search_text) desc,
    s.play_count desc,
    s.view_count desc
  limit least(greatest(max_results, 1), 50);
$$;
