"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWakeLock } from "@/lib/useWakeLock";
import { partyErrorMessage } from "@/lib/party/errors";
import type { QueueRow } from "@/lib/party/types";
import { supabaseBrowser } from "@/lib/party/usePartyState";
import { MIC_MESSAGES, VoiceRecorder } from "./recorder";
import { scoreSong } from "./score";

/** Nota que o celular mostra para quem acabou de cantar. */
export type MyResult = { itemId: string; score: number | null; note: string | null };

/** Tenta enviar por uns segundos: o Wi-Fi da festa pode falhar bem na hora. */
async function sendScore(itemId: string, score: number | null, detail: object) {
  let last: { message?: string } | null = null;
  for (let i = 0; i < 5; i++) {
    const { error } = await supabaseBrowser().rpc("submit_score", { p_item: itemId, p_score: score, p_detail: detail });
    if (!error) return null;
    last = error;
    if (/^[A-Z_]+$/.test(error.message ?? "")) break; // regra da festa: tentar de novo não muda
    await new Promise((r) => setTimeout(r, 1500));
  }
  return last;
}

/**
 * Microfone de quem está cantando. Liga no toque do botão, escuta até a TV avisar
 * que a música terminou, fecha a nota e envia.
 */
export function useSinger({ items, meId, paused }: { items: QueueRow[]; meId: string; paused: boolean }) {
  const [recorder, setRecorder] = useState<VoiceRecorder | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MyResult | null>(null);
  const live = useRef<VoiceRecorder | null>(null);

  useWakeLock(recorder !== null);

  const release = useCallback(() => {
    live.current?.stop();
    live.current = null;
    setRecorder(null);
    setItemId(null);
  }, []);

  // Fechou a página: solta o microfone.
  useEffect(() => () => live.current?.stop(), []);

  useEffect(() => {
    if (live.current) live.current.paused = paused;
  }, [recorder, paused]);

  const start = useCallback(
    async (item: QueueRow) => {
      setStarting(true);
      setError(null);
      const rec = await VoiceRecorder.start(() => {
        release();
        setError("O microfone desligou. Toque no botão para ligar de novo.");
      });
      if (typeof rec === "string") {
        setStarting(false);
        setError(MIC_MESSAGES[rec]);
        return;
      }
      const { error } = await supabaseBrowser().rpc("set_mic", { p_item: item.id });
      setStarting(false);
      if (error) {
        rec.stop();
        setError(partyErrorMessage(error));
        return;
      }
      live.current = rec;
      setItemId(item.id);
      setRecorder(rec);
    },
    [release],
  );

  // A música terminou na TV: fecha a nota e envia.
  const song = itemId ? items.find((i) => i.id === itemId) : undefined;
  const finished = recorder !== null && items.length > 0 && song?.status !== "playing";
  useEffect(() => {
    if (!finished || !live.current || !itemId) return;
    const frames = live.current.frames;
    const ended = song?.status === "done" || song?.status === "skipped";
    // Reage a um aviso que vem da TV, por isso mexe no estado aqui.
    release();
    if (!ended || song?.user_id !== meId) return;
    const { score, detail } = scoreSong(frames, song.duration_seconds);
    sendScore(itemId, score, detail).then((err) => {
      setResult({ itemId, score: err ? null : score, note: err ? partyErrorMessage(err) : null });
    });
  }, [finished, itemId, song, meId, release]);

  return { recorder, starting, error, start, result, clearResult: () => setResult(null) };
}
