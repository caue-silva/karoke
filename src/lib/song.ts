/** Formato de música usado nas telas (catálogo ou busca extra no YouTube). */
export type Song = {
  youtubeId: string;
  artist: string;
  title: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  source: "catalog" | "youtube";
};

type SongRow = {
  youtube_id: string;
  artist: string;
  title: string;
  thumbnail_url: string | null;
  duration_seconds: number | null;
};

export function fromRow(r: SongRow): Song {
  return {
    youtubeId: r.youtube_id,
    artist: r.artist,
    title: r.title,
    thumbnailUrl: r.thumbnail_url,
    durationSeconds: r.duration_seconds,
    source: "catalog",
  };
}

/** Mesma normalização do banco: sem acento, minúsculas, só letras e números. */
export function normalizeQuery(q: string) {
  return q
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Tira músicas repetidas (mesmo artista e mesma música em vídeos diferentes). Mantém a primeira. */
export function dedupeSongs(songs: Song[]) {
  const seen = new Set<string>();
  return songs.filter((s) => {
    const key = `${normalizeQuery(s.artist.replace(/&/g, " e "))}|${normalizeQuery(s.title)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
