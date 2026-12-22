export type PlayerState = "idle" | "between" | "playing" | "paused";

export type Party = {
  id: string;
  code: string;
  host_id: string;
  status: "open" | "ended";
  player_state: PlayerState;
  command: "pause" | "resume" | "skip" | null;
  command_id: string | null;
  created_at: string;
};

export type QueueItemStatus = "waiting" | "playing" | "done" | "skipped" | "error" | "removed";

export type QueueRow = {
  id: string;
  party_id: string;
  user_id: string;
  singer_name: string;
  youtube_id: string;
  title: string;
  artist: string;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  source: "catalog" | "youtube";
  status: QueueItemStatus;
  sort_key: number;
  started_at: string | null;
  finished_at: string | null;
  /** O celular de quem canta está ouvindo: a TV espera a nota no fim. */
  mic_on: boolean;
  /** 0 a 100. Vazio = sem nota ("Cantou de coração!"). */
  score: number | null;
  scored_at: string | null;
};

export type Member = { user_id: string; display_name: string };

export function songLabel(item: { title: string; artist: string }) {
  return item.artist ? `${item.title} (${item.artist})` : item.title;
}

/**
 * Endereço que os celulares devem abrir.
 * Publicado na internet: o próprio endereço do site.
 * Testando em casa: a TV abre por "localhost" (o YouTube recusa muitos vídeos quando a
 * página abre por número de IP), e o celular precisa do IP do notebook na rede Wi-Fi.
 */
export function guestBaseUrl(pageOrigin: string, lanOrigin: string | null, appUrl = process.env.NEXT_PUBLIC_APP_URL) {
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(pageOrigin);
  return (appUrl || (isLocal && lanOrigin) || pageOrigin).replace(/\/$/, "");
}

/** Endereço que vai no QR Code. */
export function partyUrl(base: string, code: string) {
  return `${base}/festa/${code}`;
}

/** Endereço curto, para ler na TV e digitar no celular. */
export function siteHost(base: string) {
  return base.replace(/^https?:\/\//, "");
}
