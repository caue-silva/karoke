/** Limites da cota diária do YouTube (o Google libera 10.000 unidades por dia). */
export const YOUTUBE_DAILY_QUOTA = 10_000;

/** A busca extra para quando o total do dia chegar aqui, sobrando cota para atualizar o catálogo. */
export const SEARCH_QUOTA_CEILING = 8_000;

/** Custos oficiais de cada chamada. */
export const COST = { search: 100, list: 1 } as const;

/** Quantos dias uma busca extra fica guardada no cache. */
export const SEARCH_CACHE_DAYS = 7;

/** Cada canal é atualizado de novo depois deste número de dias. */
export const CHANNEL_REFRESH_DAYS = 7;
