"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { QueueManager } from "@/components/QueueManager";
import { SongSearch } from "@/components/SongSearch";
import { VoiceMeter } from "@/components/VoiceMeter";
import { NO_SCORE_PHRASE, phraseFor } from "@/config/score";
import { partyErrorMessage } from "@/lib/party/errors";
import { songLabel, type QueueRow } from "@/lib/party/types";
import { supabaseBrowser, usePartyState } from "@/lib/party/usePartyState";
import type { Song } from "@/lib/song";
import { useSinger } from "@/lib/voice/useSinger";

/** Avisos ficam pelo menos 8 segundos na tela. */
const NOTICE_MS = 8_000;

type Screen = "musica" | "pronto" | "fila" | "controle";
type Notice = { kind: "ok" | "error"; text: string };

export function GuestApp({
  partyId,
  code,
  me,
  isHost,
}: {
  partyId: string;
  code: string;
  me: { id: string; name: string };
  isHost: boolean;
}) {
  const supabase = supabaseBrowser();
  const { party, items, current, waiting, failed, loaded, offline, refresh } = usePartyState(partyId);
  const [screen, setScreen] = useState<Screen>("musica");
  const [added, setAdded] = useState<{ song: Song } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [seenFailures, setSeenFailures] = useState<string[]>(() => readSeenFailures(partyId));
  /** Música em que a pessoa saiu da tela "sua vez" para ver outra coisa. */
  const [leftTurn, setLeftTurn] = useState<string | null>(null);
  const singer = useSinger({ items, meId: me.id, paused: party?.player_state === "paused" });
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((n: Notice) => {
    setNotice(n);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  function go(next: Screen) {
    setScreen(next);
    setNotice(null);
    window.scrollTo({ top: 0 });
  }

  async function addSong(song: Song): Promise<string | null> {
    const { error } = await supabase.rpc("add_to_queue", {
      p_party: partyId,
      p_youtube_id: song.youtubeId,
      p_title: song.title,
      p_artist: song.artist,
      p_thumbnail_url: song.thumbnailUrl,
      p_duration_seconds: song.durationSeconds,
      p_source: song.source,
    });
    if (error) return partyErrorMessage(error);
    setAdded({ song });
    await refresh();
    go("pronto");
    return null;
  }

  // ---- Situação desta pessoa ----
  const myTurn = current?.user_id === me.id;
  const imNext = !myTurn && waiting[0]?.user_id === me.id;
  const myFailure = failed.find((i) => i.user_id === me.id && !seenFailures.includes(i.id));

  function dismissFailure(next: Screen) {
    const ids = [...seenFailures, ...failed.filter((i) => i.user_id === me.id).map((i) => i.id)];
    setSeenFailures(ids);
    try {
      localStorage.setItem(seenKey(partyId), JSON.stringify(ids));
    } catch {
      // Sem espaço ou navegação privada: o aviso só pode aparecer de novo se recarregar.
    }
    go(next);
  }
  const myWaiting = waiting.filter((i) => i.user_id === me.id);

  if (!loaded) {
    return (
      <main className="page">
        <p>Entrando na festa...</p>
      </main>
    );
  }

  if (!party || party.status === "ended") {
    return (
      <main className="page">
        <h1>A festa acabou!</h1>
        <p>Obrigado por cantar com a gente.</p>
        <Link href="/" className="btn btn-primary">
          Voltar para o início
        </Link>
      </main>
    );
  }

  const banner = myTurn ? (
    <div className="turn-banner turn-now" role="status">
      <p>É a sua vez! Pode cantar.</p>
      <button type="button" className="btn btn-dark" onClick={() => setLeftTurn(null)}>
        {singer.recorder ? "Voltar para o microfone" : "Ativar microfone para a nota"}
      </button>
    </div>
  ) : imNext ? (
    <div className="turn-banner turn-next" role="status">
      Prepare-se, você é o próximo!
    </div>
  ) : null;

  const header = (withBanner: boolean) => (
    <>
      {offline && (
        <p className="msg msg-error" role="alert">
          Sem internet. Confira o Wi-Fi do celular.
        </p>
      )}
      {withBanner && banner}
      <p className="party-tag">
        Festa <strong>{code}</strong> · {me.name}
        {isHost && <strong className="host-tag"> (anfitrião)</strong>}
      </p>
      {notice && (
        <p className={`msg ${notice.kind === "error" ? "msg-error" : "msg-ok"}`} role="status">
          {notice.text}
        </p>
      )}
    </>
  );
  const top = header(true);

  // ---------------- Nota de quem acabou de cantar ----------------
  if (singer.result) {
    const { score, note } = singer.result;
    const leave = (next: Screen) => {
      singer.clearResult();
      go(next);
    };
    return (
      <main className="page page-confirm">
        {top}
        <div className="confirm-box" role="status">
          {score === null ? (
            <>
              <p className="confirm-pos">{NO_SCORE_PHRASE}</p>
              <p>{note ?? "Ouvimos pouca voz, por isso ficou sem nota. Na próxima, cante mais perto do celular."}</p>
            </>
          ) : (
            <>
              <p className="confirm-pos">Sua nota</p>
              <p className="my-score">{score}</p>
              <p className="confirm-pos">{phraseFor(score)}</p>
            </>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => leave("musica")}>
          Escolher outra música
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => leave("fila")}>
          Ver a fila
        </button>
      </main>
    );
  }

  // ---------------- Vez de cantar ----------------
  if (myTurn && current && leftTurn !== current.id) {
    const leave = (next: Screen) => {
      setLeftTurn(current.id);
      go(next);
    };
    return (
      <main className="page">
        {header(false)}
        <h1>É a sua vez!</h1>
        <p className="now-playing">{songLabel(current)}</p>
        {singer.recorder ? (
          <>
            <VoiceMeter recorder={singer.recorder} />
            <p>Segure o celular perto da boca e deixe esta tela aberta até o fim da música.</p>
          </>
        ) : (
          <>
            {singer.error && (
              <p className="msg msg-error" role="alert">
                {singer.error}
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary btn-mic"
              onClick={() => singer.start(current)}
              disabled={singer.starting}
            >
              {singer.starting ? "Ligando o microfone..." : "Ativar microfone para a nota"}
            </button>
            <p>O celular vai perguntar se pode usar o microfone. Toque em permitir. Sua voz não é gravada.</p>
          </>
        )}
        {isHost && (
          <button type="button" className="btn btn-secondary" onClick={() => leave("controle")}>
            Controlar a TV
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => leave("fila")}>
          {singer.recorder ? "Ver a fila" : "Cantar sem nota"}
        </button>
      </main>
    );
  }

  // ---------------- A música desta pessoa não tocou ----------------
  if (myFailure) {
    return (
      <main className="page">
        {top}
        <h1>Sua música não pôde tocar</h1>
        <p className="msg msg-error" role="alert">
          O YouTube não liberou {songLabel(myFailure)}. Escolha outra música.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => dismissFailure("musica")}>
          Escolher outra música
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => dismissFailure("fila")}>
          Ver a fila
        </button>
      </main>
    );
  }

  // ---------------- Confirmação ----------------
  if (screen === "pronto" && added) {
    return (
      <main className="page page-confirm">
        {top}
        <div className="confirm-box" role="status">
          <p className="confirm-big">Pronto!</p>
          <p className="confirm-pos">
            {confirmText(added.song, current, waiting)}
          </p>
          <p>{songLabel(added.song)}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => go("fila")}>
          Ver a fila
        </button>
        {myWaiting.length + (myTurn ? 1 : 0) < 2 && (
          <button type="button" className="btn btn-secondary" onClick={() => go("musica")}>
            Escolher outra música
          </button>
        )}
      </main>
    );
  }

  // ---------------- Fila ----------------
  if (screen === "fila") {
    return (
      <main className="page">
        {top}
        <h1>Fila da festa</h1>
        <NowPlaying current={current} meId={me.id} />
        {waiting.length === 0 ? (
          <p>Ninguém na fila ainda.</p>
        ) : (
          <ol className="guest-queue">
            {waiting.map((it, idx) => (
              <li key={it.id} className={it.user_id === me.id ? "mine" : undefined}>
                <span className="pos">{idx + 1}º</span>
                <span>
                  <strong>{it.user_id === me.id ? "Você" : it.singer_name}</strong>
                  <br />
                  {songLabel(it)}
                </span>
              </li>
            ))}
          </ol>
        )}
        <nav className="bottom-bar">
          <button type="button" className="btn btn-primary" onClick={() => go("musica")}>
            Escolher música
          </button>
          {isHost && (
            <button type="button" className="btn btn-secondary" onClick={() => go("controle")}>
              Controlar a TV
            </button>
          )}
        </nav>
      </main>
    );
  }

  // ---------------- Controles do anfitrião ----------------
  if (screen === "controle" && isHost) {
    return (
      <HostControls
        top={top}
        partyId={partyId}
        current={current}
        waiting={waiting}
        playerState={party.player_state}
        showNotice={showNotice}
        refresh={refresh}
        onBack={() => go("fila")}
      />
    );
  }

  // ---------------- Escolher música ----------------
  return (
    <main className="page">
      {top}
      {isHost && (
        <section className="host-box">
          <p>
            <strong>Você é o anfitrião.</strong> Só você pode pausar, pular músicas e mudar a fila.
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => go("controle")}>
            Controlar a TV
          </button>
        </section>
      )}
      <h1>Escolha sua música</h1>
      {myWaiting.length + (myTurn ? 1 : 0) >= 2 ? (
        <p className="msg msg-ok">Você já tem 2 músicas na fila. Quando uma tocar, você pode escolher outra.</p>
      ) : (
        <SongSearch onPick={addSong} />
      )}
      <nav className="bottom-bar">
        <button type="button" className="btn btn-secondary" onClick={() => go("fila")}>
          Ver a fila
        </button>
      </nav>
    </main>
  );
}

const seenKey = (partyId: string) => `avisos-vistos-${partyId}`;

function readSeenFailures(partyId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(seenKey(partyId)) ?? "[]");
  } catch {
    return [];
  }
}

/** A posição acompanha a fila enquanto a tela de confirmação está aberta. */
function confirmText(song: Song, current: QueueRow | null, waiting: QueueRow[]) {
  if (current?.youtube_id === song.youtubeId) return "Sua música está tocando!";
  const pos = waiting.findIndex((i) => i.youtube_id === song.youtubeId) + 1;
  if (pos === 0) return "Sua música já saiu da fila.";
  return pos === 1 ? "Você é o próximo da fila!" : `Você é o ${pos}º da fila.`;
}

function NowPlaying({ current, meId }: { current: QueueRow | null; meId: string }) {
  if (!current) return <p className="now-playing">Nenhuma música tocando agora.</p>;
  return (
    <p className="now-playing">
      Cantando agora: <strong>{current.user_id === meId ? "Você" : current.singer_name}</strong>
      <br />
      {songLabel(current)}
    </p>
  );
}

function HostControls({
  top,
  partyId,
  current,
  waiting,
  playerState,
  showNotice,
  refresh,
  onBack,
}: {
  top: React.ReactNode;
  partyId: string;
  current: QueueRow | null;
  waiting: QueueRow[];
  playerState: string;
  showNotice: (n: Notice) => void;
  refresh: () => void;
  onBack: () => void;
}) {
  const supabase = supabaseBrowser();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [confirmEnd]);

  async function command(cmd: "pause" | "resume" | "skip", ok: string) {
    setBusy(true);
    const { error } = await supabase.rpc("send_command", { p_party: partyId, p_command: cmd });
    setBusy(false);
    showNotice(error ? { kind: "error", text: partyErrorMessage(error) } : { kind: "ok", text: ok });
    refresh();
  }

  async function endParty() {
    setBusy(true);
    const { error } = await supabase.rpc("end_party", { p_party: partyId });
    setBusy(false);
    if (error) showNotice({ kind: "error", text: partyErrorMessage(error) });
    refresh();
  }

  if (confirmEnd) {
    return (
      <main className="page">
        {top}
        <h1>Encerrar a festa?</h1>
        <p>A música para, a fila é apagada e ninguém consegue mais escolher músicas.</p>
        <button type="button" className="btn btn-danger" onClick={endParty} disabled={busy}>
          Sim, encerrar a festa
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setConfirmEnd(false)}>
          Não, voltar
        </button>
      </main>
    );
  }

  const paused = playerState === "paused";

  return (
    <main className="page">
      {top}
      <h1>Controlar a TV</h1>
      <NowPlaying current={current} meId="" />
      {current && (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => (paused ? command("resume", "Pronto! A música continuou.") : command("pause", "Pronto! A música foi pausada."))}
        >
          {paused ? "Continuar a música" : "Pausar a música"}
        </button>
      )}
      {(current || waiting.length > 0) && (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => command("skip", current ? "Pronto! A música foi pulada." : "Pronto! A próxima música vai começar.")}
        >
          {current ? "Pular música" : "Começar a próxima agora"}
        </button>
      )}

      <h2>Fila</h2>
      <QueueManager items={waiting} onMessage={showNotice} onChanged={refresh} />

      <button type="button" className="btn btn-secondary" onClick={() => setConfirmEnd(true)}>
        Encerrar festa
      </button>
      <nav className="bottom-bar">
        <button type="button" className="btn btn-primary" onClick={onBack}>
          Voltar para a fila
        </button>
      </nav>
    </main>
  );
}
