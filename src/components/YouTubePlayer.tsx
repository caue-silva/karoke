"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

/* Tipos mínimos da YouTube IFrame Player API. */
type YTPlayer = {
  loadVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  getPlayerState(): number;
  destroy(): void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
};
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2 };

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT!);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

export type PlayerHandle = { play(): void; pause(): void };

type Props = {
  videoId: string;
  onEnded: () => void;
  /** Códigos do YouTube: 2, 5, 100, 101, 150. 101/150 = dono não deixa tocar fora do YouTube. */
  onError: (code: number) => void;
  onPlayingChange?: (playing: boolean) => void;
};

export const YouTubePlayer = forwardRef<PlayerHandle, Props>(function YouTubePlayer(
  { videoId, onEnded, onError, onPlayingChange },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const loadedIdRef = useRef<string | null>(null);
  const callbacks = useRef({ onEnded, onError, onPlayingChange });
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    callbacks.current = { onEnded, onError, onPlayingChange };
  });

  useImperativeHandle(ref, () => ({
    play: () => playerRef.current?.playVideo(),
    pause: () => playerRef.current?.pauseVideo(),
  }));

  // Cria o player uma vez.
  useEffect(() => {
    let cancelled = false;
    loadApi().then((YT) => {
      if (cancelled || !hostRef.current) return;
      const el = document.createElement("div");
      hostRef.current.appendChild(el);
      loadedIdRef.current = videoId;
      playerRef.current = new YT.Player(el, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, fs: 0, iv_load_policy: 3, disablekb: 1 },
        events: {
          onReady: () => {
            readyRef.current = true;
            playerRef.current?.playVideo();
          },
          onStateChange: (e) => {
            if (e.data === STATE.PLAYING) setBlocked(false);
            if (e.data === STATE.PLAYING || e.data === STATE.PAUSED) {
              callbacks.current.onPlayingChange?.(e.data === STATE.PLAYING);
            }
            if (e.data === STATE.ENDED) callbacks.current.onEnded();
          },
          onError: (e) => callbacks.current.onError(e.data),
        },
      });
    });
    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Troca de música sem recriar o player.
  useEffect(() => {
    if (readyRef.current && playerRef.current && loadedIdRef.current !== videoId) {
      loadedIdRef.current = videoId;
      playerRef.current.loadVideoById(videoId);
    }
    // Se o navegador bloquear o som automático, mostra um botão para tocar.
    setBlocked(false);
    const t = setTimeout(() => {
      const st = playerRef.current?.getPlayerState?.();
      if (st !== STATE.PLAYING && st !== STATE.PAUSED && st !== STATE.ENDED) setBlocked(true);
    }, 5000);
    return () => clearTimeout(t);
  }, [videoId]);

  return (
    <div className="yt-wrap">
      <div ref={hostRef} className="yt-host" />
      {blocked && (
        <div className="yt-blocked">
          <button type="button" className="btn btn-primary" onClick={() => playerRef.current?.playVideo()}>
            Tocar a música
          </button>
        </div>
      )}
    </div>
  );
});
