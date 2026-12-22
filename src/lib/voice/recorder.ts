import { detectPitch, loudnessDb } from "./pitch";
import type { Frame } from "./score";

const STEP_MS = 50;
const FFT_SIZE = 2048;

export type MicProblem = "negado" | "sem-microfone" | "endereco" | "falhou";

/**
 * Escuta o microfone e guarda só medidas (volume e nota), nunca o som.
 * Nada do áudio sai do celular.
 */
export class VoiceRecorder {
  readonly frames: Frame[] = [];
  /** Volume agora, em decibéis. O medidor da tela lê daqui. */
  level = -100;
  paused = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;

  private constructor(
    private stream: MediaStream,
    private ctx: AudioContext,
    private analyser: AnalyserNode,
    onLost: () => void,
  ) {
    const buf = new Float32Array(FFT_SIZE);
    this.last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      // Se o celular travou por um instante, não conta esse tempo como voz.
      const dt = Math.min(now - this.last, STEP_MS * 3) / 1000;
      this.last = now;
      if (ctx.state !== "running") {
        this.level = -100;
        ctx.resume().catch(() => {});
        return;
      }
      analyser.getFloatTimeDomainData(buf);
      this.level = loudnessDb(buf);
      if (this.paused) return;
      this.frames.push({ dt, db: this.level, hz: this.level > -55 ? detectPitch(buf, ctx.sampleRate) : null });
    }, STEP_MS);
    // Ligação telefônica ou outro app tomou o microfone.
    stream.getAudioTracks()[0]?.addEventListener("ended", () => this.timer && onLost());
  }

  /** Precisa ser chamado dentro de um toque no botão (regra dos navegadores). */
  static async start(onLost: () => void): Promise<VoiceRecorder | MicProblem> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return "endereco";
    const ctx = new AudioContext();
    // Pede para ligar já, ainda dentro do toque; no iPhone, depois da permissão é tarde.
    ctx.resume().catch(() => {});
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      const mute = ctx.createGain();
      mute.gain.value = 0; // nunca toca a voz de volta no celular
      ctx.createMediaStreamSource(stream).connect(analyser);
      analyser.connect(mute).connect(ctx.destination);
      return new VoiceRecorder(stream, ctx, analyser, onLost);
    } catch (e) {
      ctx.close().catch(() => {});
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") return "negado";
      if (name === "NotFoundError") return "sem-microfone";
      return "falhou";
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream.getTracks().forEach((t) => t.stop());
    this.analyser.disconnect();
    this.ctx.close().catch(() => {});
  }
}

export const MIC_MESSAGES: Record<MicProblem, string> = {
  negado: "O celular não liberou o microfone. Toque em permitir quando ele perguntar, ou libere nos ajustes do navegador.",
  "sem-microfone": "Não achamos o microfone deste aparelho. Tente com outro celular.",
  endereco: "O microfone não funciona neste endereço. Abra a festa pelo endereço que começa com https.",
  falhou: "O microfone não ligou. Feche outros aplicativos que usam o microfone e tente de novo.",
};
