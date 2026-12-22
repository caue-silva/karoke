"use client";

import { useEffect, useRef, useState } from "react";
import type { VoiceRecorder } from "@/lib/voice/recorder";

/** Medidor grande: mostra que o celular está ouvindo a voz. */
export function VoiceMeter({ recorder }: { recorder: VoiceRecorder }) {
  const bar = useRef<HTMLDivElement>(null);
  const [heard, setHeard] = useState(false);

  useEffect(() => {
    let shown = 0;
    let lastVoice = 0;
    const iv = setInterval(() => {
      // -50 dB (quase nada) a -12 dB (bem alto) preenche a barra toda.
      const target = Math.max(0, Math.min(1, (recorder.level + 50) / 38));
      shown = target > shown ? target : shown * 0.85 + target * 0.15;
      if (bar.current) bar.current.style.transform = `scaleX(${shown.toFixed(3)})`;
      if (recorder.level > -42) lastVoice = Date.now();
      // Segura a frase por 3 segundos, para não piscar a cada respiração.
      setHeard(Date.now() - lastVoice < 3000);
    }, 80);
    return () => clearInterval(iv);
  }, [recorder]);

  return (
    <div className="voice">
      <p className="voice-text" role="status">
        {heard ? "Estamos ouvindo você!" : "Cante perto do celular"}
      </p>
      <div className="voice-meter" aria-hidden="true">
        <div ref={bar} className="voice-bar" />
      </div>
    </div>
  );
}
