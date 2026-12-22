import "server-only";
import { CHANNELS, COUNTRY, MIN_DURATION_SECONDS, type ChannelConfig } from "@/config/channels";
import { CHANNEL_REFRESH_DAYS, YOUTUBE_DAILY_QUOTA } from "@/config/youtube";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseTitle } from "./parse-title";
import {
  YouTubeQuotaError,
  bestThumb,
  getChannel,
  getPlaylistPage,
  getVideos,
  isPlayable,
  parseDuration,
} from "@/lib/youtube/api";

type Admin = ReturnType<typeof createAdminClient>;
type Log = (msg: string) => void;

export type ChannelResult = {
  key: string;
  title?: string;
  complete: boolean;
  checked: number;
  kept: number;
  removed: number;
  error?: string;
};

type ChannelState = {
  config_key: string;
  channel_id: string | null;
  last_synced_at: string | null;
  resume_token: string | null;
  run_started_at: string | null;
  run_checked: number;
  run_kept: number;
};

const keyOf = (c: ChannelConfig) => c.id ?? c.handle ?? "";

/** Conta as unidades da cota no banco antes de cada chamada ao YouTube. */
async function spend(admin: Admin, units: number) {
  const { data, error } = await admin.rpc("reserve_youtube_quota", {
    units,
    daily_limit: YOUTUBE_DAILY_QUOTA,
  });
  if (error) throw new Error(`Falha ao registrar a cota: ${error.message}`);
  if (!data) throw new YouTubeQuotaError();
}

async function syncChannel(
  admin: Admin,
  cfg: ChannelConfig,
  state: ChannelState | undefined,
  deadline: number,
  log: Log,
): Promise<ChannelResult> {
  const key = keyOf(cfg);
  // Rodada interrompida antes? Continua de onde parou.
  const resuming = Boolean(state?.resume_token && state.run_started_at);
  const runStart = resuming ? state!.run_started_at! : new Date().toISOString();
  const result: ChannelResult = {
    key,
    complete: false,
    checked: resuming ? state!.run_checked : 0,
    kept: resuming ? state!.run_kept : 0,
    removed: 0,
  };

  await spend(admin, 1);
  const channel = await getChannel(cfg);
  if (!channel) throw new Error(`Canal não encontrado: ${key}`);
  result.title = channel.title;
  log(`Canal "${channel.title}" (${channel.id})${resuming ? ` — continuando de ${result.checked} vídeos` : ""}`);

  // Lê a próxima página da playlist enquanto as anteriores são gravadas (até 4 ao mesmo tempo).
  let failure: unknown = null;
  const pending: Promise<void>[] = [];
  const processBatch = async (ids: string[]) => {
    const videos = await getVideos(ids);
    const now = new Date().toISOString();
    const rows = videos
      .filter((v) => isPlayable(v, COUNTRY, MIN_DURATION_SECONDS))
      .map((v) => {
        const raw = v.snippet?.title ?? "";
        const { artist, title } = parseTitle(raw, cfg.titleFormat);
        return {
          youtube_id: v.id,
          channel_id: channel.id,
          raw_title: raw,
          artist,
          title: title || raw,
          thumbnail_url: bestThumb(v.snippet?.thumbnails),
          duration_seconds: parseDuration(v.contentDetails?.duration),
          view_count: Number(v.statistics?.viewCount ?? 0),
          last_seen_at: now,
          updated_at: now,
        };
      });
    if (rows.length) {
      const { error } = await admin.from("songs").upsert(rows, { onConflict: "youtube_id" });
      if (error) throw new Error(`Falha ao gravar músicas: ${error.message}`);
    }
    result.checked += ids.length;
    result.kept += rows.length;
  };

  let pageToken: string | undefined = resuming ? state!.resume_token! : undefined;
  let pages = 0;
  do {
    if (failure) break;
    if (Date.now() > deadline) {
      // Sem tempo: termina o que está em andamento e guarda o ponto para a próxima rodada.
      await Promise.all(pending);
      if (failure) throw failure;
      await admin.from("catalog_channels").upsert({
        config_key: key,
        channel_id: channel.id,
        title: channel.title,
        resume_token: pageToken,
        run_started_at: runStart,
        run_checked: result.checked,
        run_kept: result.kept,
        updated_at: new Date().toISOString(),
      });
      log(`  Tempo esgotado em ${result.checked} vídeos; continua na próxima rodada.`);
      result.error = "continua na próxima rodada";
      return result;
    }
    await spend(admin, 2); // playlistItems + videos
    const page = await getPlaylistPage(channel.uploadsPlaylistId, pageToken);
    pageToken = page.nextPageToken;
    pending.push(
      processBatch(page.videoIds).catch((e) => {
        failure ??= e;
      }),
    );
    if (pending.length >= 4) await pending.shift();
    if (++pages % 20 === 0) log(`  ${result.checked} vídeos vistos, ${result.kept} podem tocar`);
  } while (pageToken);
  await Promise.all(pending);
  if (failure) throw failure;
  log(`  ${result.checked} vídeos vistos, ${result.kept} podem tocar`);

  // Lista completa: o que não apareceu agora foi apagado ou deixou de poder tocar.
  const { count, error } = await admin
    .from("songs")
    .delete({ count: "exact" })
    .eq("channel_id", channel.id)
    .lt("last_seen_at", runStart);
  if (error) throw new Error(`Falha ao remover músicas antigas: ${error.message}`);
  result.removed = count ?? 0;
  result.complete = true;

  await admin.from("catalog_channels").upsert({
    config_key: key,
    channel_id: channel.id,
    title: channel.title,
    video_count: result.kept,
    last_synced_at: new Date().toISOString(),
    last_error: null,
    resume_token: null,
    run_started_at: null,
    run_checked: 0,
    run_kept: 0,
    updated_at: new Date().toISOString(),
  });
  return result;
}

/**
 * Importa/atualiza o catálogo.
 * onlyDue: só canais que não foram atualizados nos últimos CHANNEL_REFRESH_DAYS dias.
 * timeLimitMs: para antes de estourar o tempo da função (a próxima rodada continua).
 */
export async function syncCatalog({
  onlyDue = false,
  timeLimitMs = Infinity,
  log = () => {},
}: { onlyDue?: boolean; timeLimitMs?: number; log?: Log } = {}) {
  const admin = createAdminClient();
  const deadline = Date.now() + timeLimitMs;
  const results: ChannelResult[] = [];

  const configured = CHANNELS.filter((c) => keyOf(c));
  const { data: statesData, error: statesError } = await admin
    .from("catalog_channels")
    .select("config_key, channel_id, last_synced_at, resume_token, run_started_at, run_checked, run_kept");
  if (statesError) throw new Error(`Falha ao ler os canais: ${statesError.message}`);
  const states = (statesData ?? []) as ChannelState[];
  const stateByKey = new Map(states.map((s) => [s.config_key, s]));

  // Canais tirados da configuração: some com as músicas deles.
  const configuredKeys = new Set(configured.map(keyOf));
  for (const s of states) {
    if (!configuredKeys.has(s.config_key)) {
      if (s.channel_id) await admin.from("songs").delete().eq("channel_id", s.channel_id);
      await admin.from("catalog_channels").delete().eq("config_key", s.config_key);
      log(`Canal removido da configuração: ${s.config_key}`);
    }
  }

  const dueBefore = Date.now() - CHANNEL_REFRESH_DAYS * 86_400_000;
  const queue = configured
    .filter((c) => {
      if (!onlyDue) return true;
      const st = stateByKey.get(keyOf(c));
      if (st?.resume_token) return true;
      return !st?.last_synced_at || new Date(st.last_synced_at).getTime() < dueBefore;
    })
    .sort((a, b) => {
      // Primeiro quem parou no meio, depois quem está há mais tempo sem atualizar.
      const sa = stateByKey.get(keyOf(a));
      const sb = stateByKey.get(keyOf(b));
      if (Boolean(sa?.resume_token) !== Boolean(sb?.resume_token)) return sa?.resume_token ? -1 : 1;
      return (sa?.last_synced_at ?? "").localeCompare(sb?.last_synced_at ?? "");
    });

  for (const cfg of queue) {
    if (Date.now() > deadline) break;
    try {
      const r = await syncChannel(admin, cfg, stateByKey.get(keyOf(cfg)), deadline, log);
      results.push(r);
      if (!r.complete) break;
    } catch (e) {
      const key = keyOf(cfg);
      const quota = e instanceof YouTubeQuotaError;
      const message = quota ? "cota do YouTube esgotada" : (e as Error).message;
      log(`Erro em ${key}: ${message}`);
      // Cota acabou: guarda o ponto e continua amanhã. Outro erro: recomeça o canal do zero.
      await admin.from("catalog_channels").upsert({
        config_key: key,
        last_error: message,
        ...(quota ? {} : { resume_token: null, run_started_at: null, run_checked: 0, run_kept: 0 }),
        updated_at: new Date().toISOString(),
      });
      results.push({ key, complete: false, checked: 0, kept: 0, removed: 0, error: message });
      if (e instanceof YouTubeQuotaError) break;
    }
  }

  return { configured: configured.length, processed: results };
}
