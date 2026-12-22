"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import type { Song } from "@/lib/song";

type Props = {
  /** Chamado ao tocar em "Colocar na fila". Devolve a mensagem de erro, ou null se deu certo. */
  onPick: (song: Song) => Promise<string | null> | string | null;
};

type Status = "idle" | "loading" | "done" | "error";

export function SongSearch({ onPick }: Props) {
  const [query, setQuery] = useState("");
  const [top, setTop] = useState<Song[]>([]);
  const [results, setResults] = useState<Song[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [ytSongs, setYtSongs] = useState<Song[] | null>(null);
  const [ytStatus, setYtStatus] = useState<Status>("idle");
  const [ytError, setYtError] = useState<string | null>(null);
  const [pickError, setPickError] = useState<{ id: string; text: string } | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    fetch("/api/songs/top")
      .then((r) => r.json())
      .then((d) => setTop(d.songs ?? []))
      .catch(() => setTop([]));
  }, []);

  function changeQuery(value: string) {
    setQuery(value);
    setYtSongs(null);
    setYtStatus("idle");
    setYtError(null);
    setPickError(null);
    if (value.trim().length < 2) {
      reqId.current++;
      setResults([]);
      setStatus("idle");
    } else {
      setStatus("loading");
    }
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/songs/search?q=${encodeURIComponent(q)}`);
        const d = await r.json();
        if (id !== reqId.current) return;
        if (!r.ok) throw new Error(d.error);
        setResults(d.songs ?? []);
        setStatus("done");
        setError(null);
      } catch (e) {
        if (id !== reqId.current) return;
        setStatus("error");
        setError((e as Error).message || "A busca falhou. Confira a internet e tente de novo.");
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  async function searchYouTube() {
    setYtStatus("loading");
    setYtError(null);
    try {
      const r = await fetch(`/api/youtube/search?q=${encodeURIComponent(query.trim())}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setYtSongs(d.songs ?? []);
      setYtStatus("done");
    } catch (e) {
      setYtStatus("error");
      setYtError((e as Error).message || "A busca extra falhou. Tente de novo em instantes.");
    }
  }

  const [pendingId, setPendingId] = useState<string | null>(null);

  async function pick(song: Song) {
    setPendingId(song.youtubeId);
    const err = await onPick(song);
    setPendingId(null);
    setPickError(err ? { id: song.youtubeId, text: err } : null);
  }

  const showingTop = query.trim().length < 2;
  const list = showingTop ? top : results;

  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="busca">Nome da música ou do cantor</label>
        <input
          id="busca"
          className="input"
          type="search"
          value={query}
          onChange={(e) => changeQuery(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>

      {showingTop && top.length > 0 && <h3>Mais cantadas</h3>}
      {status === "loading" && <p className="hint">Procurando...</p>}
      {status === "error" && error && <p className="msg msg-error">{error}</p>}
      {status === "done" && results.length === 0 && (
        <p className="hint">Não achamos essa música no nosso catálogo. Tente procurar no YouTube.</p>
      )}

      <SongList songs={list} onPick={pick} pickError={pickError} pendingId={pendingId} />

      {status === "done" && ytSongs === null && (
        <button type="button" className="btn btn-secondary" onClick={searchYouTube} disabled={ytStatus === "loading"}>
          {ytStatus === "loading" ? "Procurando no YouTube..." : "Procurar no YouTube"}
        </button>
      )}
      {ytStatus === "error" && ytError && <p className="msg msg-error">{ytError}</p>}
      {ytSongs && (
        <>
          <h3>Do YouTube</h3>
          {ytSongs.length === 0 && <p className="hint">O YouTube também não achou. Tente escrever de outro jeito.</p>}
          <SongList songs={ytSongs} onPick={pick} pickError={pickError} pendingId={pendingId} />
        </>
      )}
    </div>
  );
}

function SongList({
  songs,
  onPick,
  pickError,
  pendingId,
}: {
  songs: Song[];
  onPick: (s: Song) => void;
  pickError: { id: string; text: string } | null;
  pendingId: string | null;
}) {
  if (songs.length === 0) return null;
  return (
    <ul className="song-list">
      {songs.map((s) => (
        <li key={s.youtubeId} className="song-card">
          {s.thumbnailUrl && <img src={s.thumbnailUrl} alt="" className="song-thumb" loading="lazy" />}
          <div className="song-info">
            <strong className="song-title">{s.title}</strong>
            {s.artist && <span className="song-artist">{s.artist}</span>}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onPick(s)} disabled={pendingId !== null}>
            {pendingId === s.youtubeId ? "Colocando..." : "Colocar na fila"}
          </button>
          {pickError?.id === s.youtubeId && <p className="msg msg-error">{pickError.text}</p>}
        </li>
      ))}
    </ul>
  );
}
