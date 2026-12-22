import { describe, expect, it } from "vitest";
import { NO_SCORE_PHRASE, phraseFor } from "@/config/score";
import { detectPitch, loudnessDb } from "./pitch";
import { scoreSong, type Frame } from "./score";

const RATE = 48_000;
const SIZE = 2048;
const STEP = 0.05;

/** Sorteio sempre igual, para o teste não variar. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

type Voice = {
  /** Desvio da nota certa, em cents. */
  off?: (note: number, r: () => number) => number;
  /** Tremor de uma medida para outra, em cents. */
  shake?: number;
  /** Parte do tempo cantando. */
  share?: number;
  amp?: number;
  /** Som da TV vazando no microfone. */
  bleed?: number;
};

/** Gera o som de alguém cantando e mede do mesmo jeito que o celular. */
function sing(seconds: number, v: Voice): Frame[] {
  const r = rng(7);
  const melody = [0, 2, 4, 5, 7, 5, 4, 2, 9, 7];
  const frames: Frame[] = [];
  let off = 0;
  for (let k = 0; k * STEP < seconds; k++) {
    const t = k * STEP;
    const note = Math.floor(t / 0.5);
    if (k % 10 === 0) off = v.off ? v.off(note, r) : 0;
    const singing = (t % 10) / 10 < (v.share ?? 0.45) && k % 10 !== 9;
    const cents = melody[note % melody.length] * 100 + off + (r() - 0.5) * 2 * (v.shake ?? 6);
    const hz = 220 * 2 ** (cents / 1200);
    const buf = new Float32Array(SIZE);
    const phase = r() * 6;
    // A música da TV também sobe e desce de volume (refrão, bateria).
    const swell = 0.2 + 0.8 * Math.abs(Math.sin(t / 3)) * (0.5 + 0.5 * r());
    for (let i = 0; i < SIZE; i++) {
      const s = i / RATE;
      let x = (r() - 0.5) * 0.002;
      if (singing) for (let h = 1; h <= 5; h++) x += ((v.amp ?? 0.15) / h) * Math.sin(2 * Math.PI * hz * h * s + phase);
      if (v.bleed) for (const f of [98, 247, 311, 466, 587]) x += ((v.bleed * swell) / 5) * Math.sin(2 * Math.PI * f * s + f + phase);
      buf[i] = x;
    }
    frames.push({ dt: STEP, db: loudnessDb(buf), hz: detectPitch(buf, RATE) });
  }
  return frames;
}

describe("detectar a nota", () => {
  it.each([82.4, 110, 196, 261.6, 440, 659.3, 987.8])("acerta %s Hz", (hz) => {
    for (const rate of [44_100, 48_000]) {
      const buf = Float32Array.from({ length: SIZE }, (_, i) => {
        const p = (2 * Math.PI * hz * i) / rate;
        return 0.1 * Math.sin(p) + 0.08 * Math.sin(2 * p) + 0.04 * Math.sin(3 * p);
      });
      const got = detectPitch(buf, rate)!;
      expect(Math.abs(1200 * Math.log2(got / hz))).toBeLessThan(5);
    }
  });
  it("chiado não é nota", () => {
    const r = rng(3);
    expect(detectPitch(Float32Array.from({ length: SIZE }, () => r() - 0.5), RATE)).toBeNull();
  });
});

describe("nota da música", () => {
  const good = scoreSong(sing(120, {}), 120);
  const ok = scoreSong(sing(120, { off: (_, r) => (r() - 0.5) * 60, shake: 25 }), 120);
  const bad = scoreSong(sing(120, { off: (_, r) => (r() - 0.5) * 100, shake: 70, share: 0.15, amp: 0.03 }), 120);

  it("quem canta melhor tira nota maior", () => {
    expect(ok.score!).toBeLessThan(90);
    expect(ok.score!).toBeGreaterThan(65);
    expect(bad.score!).toBeLessThan(60);
    expect(good.score!).toBeGreaterThanOrEqual(90);
    expect(ok.score!).toBeLessThan(good.score! - 5);
    expect(bad.score!).toBeLessThan(ok.score! - 15);
  });
  it("vídeo um pouco fora do tom padrão não prejudica", () => {
    expect(scoreSong(sing(120, { off: () => 35 }), 120).score!).toBeGreaterThanOrEqual(good.score! - 5);
  });
  it("cantar pouco abaixa a nota", () => {
    expect(scoreSong(sing(120, { share: 0.12 }), 120).score!).toBeLessThan(good.score! - 8);
  });
  it("silêncio fica sem nota", () => {
    expect(scoreSong(sing(60, { share: 0 }), 60).score).toBeNull();
  });
  it("só a música da TV ao fundo fica sem nota", () => {
    const r = scoreSong(sing(120, { share: 0, bleed: 0.05 }), 120);
    expect(r.score).toBeNull();
  });
  it("som da TV ao fundo não derruba quem canta bem", () => {
    expect(scoreSong(sing(120, { bleed: 0.02 }), 120).score!).toBeGreaterThanOrEqual(75);
  });
  it("melodia da TV tocando longe do celular não vira nota alta", () => {
    // Uma melodia limpa e afinada, mas baixa, como a caixa de som do outro lado da sala.
    const r = scoreSong(sing(120, { amp: 0.004, share: 0.8 }), 120);
    expect(r.score).toBeNull();
  });
  it("sem nenhuma medida, sem nota", () => {
    expect(scoreSong([], 200).score).toBeNull();
  });
  it("frases por faixa", () => {
    expect(phraseFor(100)).toBe("Pode largar o emprego!");
    expect(phraseFor(89)).not.toBe(phraseFor(90));
    expect(phraseFor(0)).toBeTruthy();
    expect(NO_SCORE_PHRASE).toBe("Cantou de coração!");
  });
});
