import "server-only";

/** Chamadas à YouTube Data API v3. Só roda no servidor: a chave nunca vai para o navegador. */

const BASE = "https://www.googleapis.com/youtube/v3";

export class YouTubeQuotaError extends Error {
  constructor() {
    super("Cota diária do YouTube esgotada");
  }
}

export class YouTubeApiError extends Error {}

function apiKey() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("Falta YOUTUBE_API_KEY no .env.local");
  return key;
}

async function call<T>(endpoint: string, params: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(`${BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  url.searchParams.set("key", apiKey());

  const res = await fetch(url, { cache: "no-store" });
  if (res.ok) return (await res.json()) as T;

  const body = (await res.json().catch(() => null)) as {
    error?: { message?: string; errors?: Array<{ reason?: string }> };
  } | null;
  const reasons = body?.error?.errors?.map((e) => e.reason) ?? [];
  if (res.status === 403 && reasons.some((r) => r === "quotaExceeded" || r === "dailyLimitExceeded")) {
    throw new YouTubeQuotaError();
  }
  throw new YouTubeApiError(`YouTube ${endpoint} ${res.status}: ${body?.error?.message ?? res.statusText}`);
}

type Thumbs = Record<string, { url: string; width?: number; height?: number } | undefined>;

export type YtVideo = {
  id: string;
  snippet?: {
    title: string;
    channelId: string;
    liveBroadcastContent?: string;
    thumbnails?: Thumbs;
  };
  status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string };
  contentDetails?: { duration?: string; regionRestriction?: { allowed?: string[]; blocked?: string[] } };
  statistics?: { viewCount?: string };
};

/** Descobre o ID do canal e a playlist de uploads. 1 unidade. */
export async function getChannel(ref: { id?: string; handle?: string }) {
  const data = await call<{
    items?: Array<{ id: string; snippet?: { title: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
  }>("channels", {
    part: "snippet,contentDetails",
    id: ref.id,
    forHandle: ref.id ? undefined : ref.handle,
  });
  const item = data.items?.[0];
  const uploads = item?.contentDetails?.relatedPlaylists?.uploads;
  if (!item || !uploads) return null;
  return { id: item.id, title: item.snippet?.title ?? "", uploadsPlaylistId: uploads };
}

/** Uma página (até 50) de vídeos de uma playlist. 1 unidade. */
export async function getPlaylistPage(playlistId: string, pageToken?: string) {
  const data = await call<{
    nextPageToken?: string;
    items?: Array<{ contentDetails?: { videoId?: string } }>;
  }>("playlistItems", { part: "contentDetails", playlistId, maxResults: 50, pageToken });
  return {
    videoIds: (data.items ?? []).map((i) => i.contentDetails?.videoId).filter((v): v is string => Boolean(v)),
    nextPageToken: data.nextPageToken,
  };
}

/** Detalhes de até 50 vídeos. 1 unidade. */
export async function getVideos(ids: string[]) {
  if (ids.length === 0) return [];
  const data = await call<{ items?: YtVideo[] }>("videos", {
    part: "snippet,status,contentDetails,statistics",
    id: ids.slice(0, 50).join(","),
    maxResults: 50,
  });
  return data.items ?? [];
}

/** Busca vídeos. 100 unidades. */
export async function searchVideos(q: string, country: string) {
  const data = await call<{ items?: Array<{ id?: { videoId?: string } }> }>("search", {
    part: "snippet",
    q,
    type: "video",
    videoEmbeddable: "true",
    regionCode: country,
    relevanceLanguage: "pt",
    maxResults: 15,
  });
  return (data.items ?? []).map((i) => i.id?.videoId).filter((v): v is string => Boolean(v));
}

/** "PT1H2M3S" -> 3723 */
export function parseDuration(iso?: string) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? "");
  if (!m) return null;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

export function bestThumb(t?: Thumbs) {
  return t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? null;
}

/** O vídeo pode tocar dentro do nosso site, neste país? */
export function isPlayable(v: YtVideo, country: string, minSeconds: number) {
  if (!v.status?.embeddable) return false;
  if (v.status.privacyStatus !== "public") return false;
  if (v.status.uploadStatus && v.status.uploadStatus !== "processed") return false;
  if (v.snippet?.liveBroadcastContent && v.snippet.liveBroadcastContent !== "none") return false;
  const rr = v.contentDetails?.regionRestriction;
  if (rr?.blocked?.includes(country)) return false;
  if (rr?.allowed && !rr.allowed.includes(country)) return false;
  const secs = parseDuration(v.contentDetails?.duration);
  if (secs !== null && secs < minSeconds) return false;
  return true;
}
