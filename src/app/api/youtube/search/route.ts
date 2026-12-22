import { COUNTRY, MIN_DURATION_SECONDS } from "@/config/channels";
import { COST, SEARCH_CACHE_DAYS, SEARCH_QUOTA_CEILING, YOUTUBE_DAILY_QUOTA } from "@/config/youtube";
import { parseTitle } from "@/lib/catalog/parse-title";
import { normalizeQuery, type Song } from "@/lib/song";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/server";
import {
  YouTubeQuotaError,
  bestThumb,
  getVideos,
  isPlayable,
  parseDuration,
  searchVideos,
} from "@/lib/youtube/api";

const QUOTA_MESSAGE = "A busca extra volta amanhã de manhã. Tente uma música do nosso catálogo.";

/** Busca de reserva no YouTube, quando a música não está no catálogo. Só para quem está logado. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Entre na sua conta para buscar no YouTube." }, { status: 401 });

  const raw = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  const key = normalizeQuery(raw);
  if (key.length < 2) return Response.json({ songs: [] });

  const admin = createAdminClient();

  // 1. Cache
  const since = new Date(Date.now() - SEARCH_CACHE_DAYS * 86_400_000).toISOString();
  const { data: cached } = await admin
    .from("search_cache")
    .select("results")
    .eq("query", key)
    .gte("created_at", since)
    .maybeSingle();
  if (cached) return Response.json({ songs: cached.results as Song[], cached: true });

  // 2. Cota: busca (100) + conferência dos vídeos (1)
  const { data: allowed, error: quotaError } = await admin.rpc("reserve_youtube_quota", {
    units: COST.search + COST.list,
    daily_limit: SEARCH_QUOTA_CEILING,
  });
  if (quotaError) {
    console.error("reserve_youtube_quota", quotaError);
    return Response.json({ error: "A busca extra falhou. Tente de novo em instantes." }, { status: 500 });
  }
  if (!allowed) return Response.json({ error: QUOTA_MESSAGE, quotaExhausted: true }, { status: 429 });

  // 3. YouTube
  try {
    const ids = await searchVideos(`${raw} karaokê`, COUNTRY);
    const videos = await getVideos(ids);
    const byId = new Map(videos.map((v) => [v.id, v]));
    const songs: Song[] = ids
      .map((id) => byId.get(id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v) && isPlayable(v!, COUNTRY, MIN_DURATION_SECONDS))
      .map((v) => {
        const parsed = parseTitle(v.snippet?.title ?? "");
        return {
          youtubeId: v.id,
          artist: parsed.artist,
          title: parsed.title || v.snippet?.title || "",
          thumbnailUrl: bestThumb(v.snippet?.thumbnails),
          durationSeconds: parseDuration(v.contentDetails?.duration),
          source: "youtube" as const,
        };
      });

    await admin.from("search_cache").upsert({ query: key, results: songs, created_at: new Date().toISOString() });
    return Response.json({ songs });
  } catch (e) {
    if (e instanceof YouTubeQuotaError) {
      // O Google diz que acabou: marca o dia como cheio para não tentar de novo.
      await admin.rpc("reserve_youtube_quota", { units: 0, daily_limit: YOUTUBE_DAILY_QUOTA });
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
      await admin.from("youtube_quota").update({ units_used: YOUTUBE_DAILY_QUOTA }).eq("day", today);
      return Response.json({ error: QUOTA_MESSAGE, quotaExhausted: true }, { status: 429 });
    }
    console.error("youtube search", e);
    return Response.json({ error: "A busca extra falhou. Tente de novo em instantes." }, { status: 502 });
  }
}
