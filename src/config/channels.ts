/**
 * Canais de karaokê usados no catálogo.
 *
 * Cada canal pode ser informado pelo ID (começa com "UC") ou pelo @nome.
 * titleFormat diz em que ordem o canal escreve os títulos:
 *   "artist-title"  ->  "Chitãozinho e Xororó - Evidências"
 *   "title-artist"  ->  "Evidências - Chitãozinho e Xororó"
 */
export type ChannelConfig = {
  id?: string;
  handle?: string;
  label: string;
  titleFormat: "artist-title" | "title-artist";
};

export const CHANNELS: ChannelConfig[] = [
  // "⭐ Recomeçar - Restart (Karaokê Version) (Cover)"
  { handle: "@muramatsukaraoke", label: "Muramatsu Karaoke", titleFormat: "title-artist" },
  // "Karaokê - Temporal de Amor - Leandro e Leonardo"
  { handle: "@Karaoke.Brasil.Melhores", label: "Karaoke Brasil", titleFormat: "title-artist" },
  // "Noah Kahan - Doors (Karaoke Version)"
  { handle: "@partytymekaraokechannel6967", label: "Party Tyme Karaoke", titleFormat: "artist-title" },
];

/** País usado para descartar vídeos bloqueados aqui. */
export const COUNTRY = "BR";

/** Vídeos mais curtos que isso não entram (vinhetas, "shorts"). */
export const MIN_DURATION_SECONDS = 60;
