"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PartyQr } from "@/components/PartyQr";
import { QueueManager } from "@/components/QueueManager";
import { YouTubePlayer, type PlayerHandle } from "@/components/YouTubePlayer";
import { partyErrorMessage } from "@/lib/party/errors";
import { guestBaseUrl, siteHost, songLabel, type Party, type PlayerState } from "@/lib/party/types";
import { supabaseBrowser, usePartyState } from "@/lib/party/usePartyState";
import { useWakeLock } from "@/lib/useWakeLock";
import { ScoreScreen } from "./ScoreScreen";

/** Tempo mínimo de qualquer aviso na tela (regra: nada some antes de 8 segundos). */
const NOTICE_MS = 8_000;
/** Contagem antes da próxima música, e tempo da tela da nota. */
const BETWEEN_SECONDS = 10;
/** Quanto a TV espera o celular enviar a nota. */
const SCORE_WAIT_MS = 8_000;

type Notice = { text: string; kind: "ok" | "error" };

// ---------------------------------------------------------------------------
// Tela inicial: abrir a festa (o clique também libera o som do vídeo no navegador)
// ---------------------------------------------------------------------------
export function TvApp({
  hostName,
  openCode,
  lanOrigin,
}: {
  hostName: string;
  openCode: string | null;
  lanOrigin: string | null;
}) {
  const [party, setParty] = useState<Party | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(isNew: boolean) {
    setBusy(true);
    setError(null);
    // Tela cheia é um extra: se o navegador recusar, a festa começa do mesmo jeito.
    document.documentElement.requestFullscreen?.().catch(() => {});
    const { data, error } = await supabaseBrowser().rpc("open_party", { p_new: isNew });
    setBusy(false);
    if (error || !data) {
      setError(partyErrorMessage(error));
      return;
    }
    setParty(data as Party);
  }

  if (party) {
    const base = guestBaseUrl(window.location.origin, lanOrigin);
    return <TvParty key={party.id} partyId={party.id} code={party.code} base={base} onNewParty={() => open(true)} />;
  }

  return (
    <main className="tv tv-center">
      <h1>Karaokê da Festa</h1>
      <p>Olá, {hostName || "anfitrião"}!</p>
      {error && <p className="msg msg-error">{error}</p>}
      <div className="tv-narrow">
        {openCode ? (
          <>
            <button type="button" className="btn btn-primary" onClick={() => open(false)} disabled={busy}>
              Continuar a festa {openCode}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => open(true)} disabled={busy}>
              Começar uma festa nova
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => open(false)} disabled={busy}>
            {busy ? "Abrindo..." : "Começar festa"}
          </button>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// A festa na TV
// ---------------------------------------------------------------------------
function TvParty({
  partyId,
  code,
  base,
  onNewParty,
}: {
  partyId: string;
  code: string;
  base: string;
  onNewParty: () => void;
}) {
  const supabase = supabaseBrowser();
  const { party, items, current, waiting, loaded, offline, refresh } = usePartyState(partyId);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [countdown, setCountdown] = useState(BETWEEN_SECONDS);
  const [paused, setPaused] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [lastSinger, setLastSinger] = useState<string | null>(null);
  /** Música que acabou de terminar: a TV mostra a nota dela. */
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [scoreLate, setScoreLate] = useState(false);
  const playerRef = useRef<PlayerHandle>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipCountdown = useRef(false);
  const starting = useRef(false);
  const seenCommand = useRef<string | null | undefined>(undefined);

  const scored = scoringId ? items.find((i) => i.id === scoringId) : undefined;
  const view: "ended" | "playing" | "score" | "between" | "idle" =
    party?.status === "ended"
      ? "ended"
      : current
        ? "playing"
        : scored
          ? "score"
          : waiting.length > 0
            ? "between"
            : "idle";
  /** O celular de quem cantou ainda está fechando a nota. */
  const calculating = Boolean(scored?.mic_on && !scored.scored_at && !scoreLate);
  const upNext = waiting[0];

  const showNotice = useCallback((n: Notice) => {
    setNotice(n);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  // Tela sempre acesa.
  useWakeLock(true);

  const startNext = useCallback(async () => {
    if (starting.current) return;
    starting.current = true;
    const { error } = await supabase.rpc("start_next", { p_party: partyId });
    starting.current = false;
    if (error) showNotice({ kind: "error", text: partyErrorMessage(error) });
    await refresh();
    setScoringId(null);
  }, [supabase, partyId, refresh, showNotice]);

  const finishCurrent = useCallback(
    async (status: "done" | "skipped" | "error") => {
      if (!current) return;
      setLastSinger(current.singer_name);
      // Mostra a nota no fim da música. Pulada: só se a pessoa ligou o microfone e cantou mais da metade.
      const sungSeconds = current.started_at ? (Date.now() - Date.parse(current.started_at)) / 1000 : 0;
      const showScore =
        status === "done" ||
        (status === "skipped" && current.mic_on && sungSeconds >= (current.duration_seconds ?? 0) / 2);
      setScoreLate(false);
      setScoringId(showScore ? current.id : null);
      if (showScore) skipCountdown.current = false;
      setPaused(false);
      const { error } = await supabase.rpc("finish_item", { p_item: current.id, p_status: status });
      if (error) showNotice({ kind: "error", text: partyErrorMessage(error) });
      refresh();
    },
    [supabase, current, refresh, showNotice],
  );

  // Fila vazia: a próxima música que alguém escolher volta a ter a contagem.
  useEffect(() => {
    if (view === "idle") skipCountdown.current = false;
  }, [view]);

  // Entre músicas: contagem de 10 segundos e começa a próxima sozinha.
  useEffect(() => {
    if (view !== "between") return;
    const deadline = Date.now() + (skipCountdown.current ? 0 : BETWEEN_SECONDS * 1000);
    skipCountdown.current = false;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown(left);
      if (left <= 0) {
        clearInterval(iv);
        startNext();
      }
    };
    const iv = setInterval(tick, 250);
    tick();
    return () => clearInterval(iv);
  }, [view, startNext]);

  // Tela da nota: espera o celular enviar, mostra por 10 segundos e segue a fila.
  useEffect(() => {
    if (view !== "score") return;
    if (calculating) {
      const t = setTimeout(() => setScoreLate(true), SCORE_WAIT_MS);
      return () => clearTimeout(t);
    }
    const deadline = Date.now() + BETWEEN_SECONDS * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown(left);
      if (left <= 0) {
        clearInterval(iv);
        startNext(); // sem ninguém na fila, volta para a tela do QR Code
      }
    };
    const iv = setInterval(tick, 250);
    tick();
    return () => clearInterval(iv);
  }, [view, calculating, startNext]);

  const skip = useCallback(() => {
    if (current) {
      skipCountdown.current = true;
      showNotice({ kind: "ok", text: "Música pulada." });
      finishCurrent("skipped");
    } else if (view === "between" || view === "score") {
      startNext();
    }
  }, [current, view, finishCurrent, startNext, showNotice]);

  // Comandos vindos do celular do anfitrião.
  useEffect(() => {
    if (!party) return;
    if (seenCommand.current === undefined) {
      seenCommand.current = party.command_id; // ignora o comando antigo que já estava lá
      return;
    }
    if (party.command_id === seenCommand.current) return;
    seenCommand.current = party.command_id;
    // Reage a um comando que chegou de fora (o celular), por isso mexe no estado aqui.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (party.command === "pause") {
      playerRef.current?.pause();
      showNotice({ kind: "ok", text: "Música pausada pelo celular." });
    } else if (party.command === "resume") {
      playerRef.current?.play();
      showNotice({ kind: "ok", text: "Música continuando." });
    } else if (party.command === "skip") {
      skip();
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [party, skip, showNotice]);

  // Conta para o celular do anfitrião o que a TV está mostrando.
  useEffect(() => {
    if (!party || party.status !== "open") return;
    const desired: PlayerState =
      view === "playing" ? (paused ? "paused" : "playing") : view === "between" || view === "score" ? "between" : "idle";
    if (party.player_state !== desired) {
      supabase.rpc("set_player_state", { p_party: partyId, p_state: desired }).then(() => {});
    }
  }, [party, view, paused, supabase, partyId]);

  // A tecla Esc fecha a tela da fila.
  useEffect(() => {
    if (!queueOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setQueueOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [queueOpen]);

  function revealControls() {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), NOTICE_MS);
  }

  function togglePause() {
    if (paused) playerRef.current?.play();
    else playerRef.current?.pause();
    revealControls();
  }

  const noticeBox = notice && (
    <div className={`tv-notice ${notice.kind === "error" ? "msg-error" : "msg-ok"}`} role="status">
      {notice.text}
    </div>
  );
  const offlineBox = offline && (
    <div className="tv-offline" role="alert">
      Sem internet. Confira a conexão do computador.
    </div>
  );

  if (!loaded) {
    return (
      <main className="tv tv-center">
        <p className="tv-big">Abrindo a festa...</p>
      </main>
    );
  }

  if (view === "ended") {
    return (
      <main className="tv tv-center">
        <h1>A festa acabou!</h1>
        <p className="tv-big">Obrigado a todos por cantar.</p>
        <div className="tv-narrow">
          <button type="button" className="btn btn-primary" onClick={onNewParty}>
            Começar uma festa nova
          </button>
        </div>
      </main>
    );
  }

  const queueOverlay = queueOpen && (
    <div className="tv-overlay" role="dialog" aria-label="Fila da festa">
      <div className="tv-overlay-bar">
        <h2>Fila da festa {code}</h2>
        <button type="button" className="btn btn-primary btn-close" onClick={() => setQueueOpen(false)} autoFocus>
          <span aria-hidden="true">✕</span> Fechar e voltar
        </button>
      </div>
      <div className="tv-panel tv-overlay-body">
        <QueueManager items={waiting} onMessage={showNotice} onChanged={refresh} />
      </div>
    </div>
  );

  if (view === "idle") {
    return (
      <main className="tv tv-idle">
        {offlineBox}
        {noticeBox}
        <h1>Karaokê da Festa</h1>
        <div className="tv-join">
          <PartyQr base={base} code={code} className="qr-big" />
          <div className="tv-join-text">
            <p className="tv-big">Aponte a câmera do celular aqui</p>
            <p>Ou entre em {siteHost(base)} e digite o código:</p>
            <p className="tv-code">{code}</p>
          </div>
        </div>
        <p className="tv-big">
          {lastSinger ? "A fila acabou. Escolha a próxima música pelo celular!" : "Escolha a primeira música pelo celular!"}
        </p>
      </main>
    );
  }

  if (view === "score" && scored) {
    return (
      <main className="tv tv-between">
        {offlineBox}
        {noticeBox}
        <ScoreScreen item={scored} calculating={calculating} upNext={upNext} countdown={countdown} onNext={startNext} />
        <aside className="tv-between-qr">
          <PartyQr base={base} code={code} className="qr-big" />
          <p>Aponte a câmera do celular aqui</p>
          <p className="tv-code">{code}</p>
        </aside>
      </main>
    );
  }

  if (view === "between") {
    return (
      <main className="tv tv-between">
        {offlineBox}
        {noticeBox}
        <section className="tv-between-main">
          <h1>Vai começar!</h1>
          {upNext && (
            <p className="tv-big">
              Próximo: <strong className="hl">{upNext.singer_name}</strong> – {songLabel(upNext)}
            </p>
          )}
          <p>Começa em {countdown} segundos.</p>
          <div className="tv-narrow">
            <button type="button" className="btn btn-primary" onClick={startNext}>
              Começar agora
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setQueueOpen(true)}>
              Ver a fila
            </button>
          </div>
        </section>
        <aside className="tv-between-qr">
          <PartyQr base={base} code={code} className="qr-big" />
          <p>Aponte a câmera do celular aqui</p>
          <p className="tv-code">{code}</p>
        </aside>
        {queueOverlay}
      </main>
    );
  }

  // view === "playing"
  return (
    <main className="tv tv-player" onMouseMove={revealControls} onTouchStart={revealControls}>
      {current && (
        <YouTubePlayer
          ref={playerRef}
          videoId={current.youtube_id}
          onEnded={() => finishCurrent("done")}
          onError={() => {
            skipCountdown.current = true;
            showNotice({ kind: "error", text: "Essa música não pôde tocar. Seguindo a fila." });
            finishCurrent("error");
          }}
          onPlayingChange={(p) => setPaused(!p)}
        />
      )}
      {/* Camada transparente sobre o vídeo: o vídeo do YouTube não deixa a página perceber o mouse. */}
      <div className="tv-shield" onClick={revealControls} aria-hidden="true" />
      {offlineBox}
      {noticeBox}

      <div className="tv-corner-qr">
        <PartyQr base={base} code={code} />
        <span>{code}</span>
      </div>

      {controlsVisible && !queueOpen && (
        <div className="tv-controls">
          <button type="button" className="btn btn-primary" onClick={togglePause}>
            {paused ? "Continuar" : "Pausar"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={skip}>
            Pular música
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setQueueOpen(true)}>
            Ver a fila
          </button>
        </div>
      )}

      {queueOverlay}

      <footer className="tv-strip">
        <span>
          {paused ? "Música pausada" : "Cantando agora"}: <strong>{current?.singer_name}</strong> – {current && songLabel(current)}
        </span>
        <span>
          Próximo: <strong>{upNext ? upNext.singer_name : "ninguém ainda"}</strong>
        </span>
      </footer>
    </main>
  );
}
