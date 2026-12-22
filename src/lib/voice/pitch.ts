/** Faixa da voz cantada, do grave masculino ao agudo feminino. */
const MIN_HZ = 70;
const MAX_HZ = 1100;
/** Quanto menor, mais exigente para considerar que o som é uma nota. */
const THRESHOLD = 0.15;
const MAX_APERIODICITY = 0.25;

/** Volume em decibéis (0 = máximo, -100 = silêncio). */
export function loudnessDb(buf: Float32Array) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.max(-100, 10 * Math.log10(sum / buf.length + 1e-12));
}

/** Descobre a nota cantada (em Hz) pelo método YIN. Devolve null se não for um som com nota. */
export function detectPitch(buf: Float32Array, sampleRate: number): number | null {
  const maxTau = Math.min(Math.ceil(sampleRate / MIN_HZ), Math.floor(buf.length / 2));
  const minTau = Math.max(2, Math.floor(sampleRate / MAX_HZ));
  const window = buf.length - maxTau;
  const d = new Float32Array(maxTau + 1);
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < window; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    running += sum;
    d[tau] = running > 0 ? (sum * tau) / running : 1;
  }

  // Primeiro vale abaixo do limite; se não houver, o menor de todos.
  let best = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (d[tau] < THRESHOLD) {
      while (tau + 1 < maxTau && d[tau + 1] < d[tau]) tau++;
      best = tau;
      break;
    }
  }
  if (best < 0) {
    best = minTau;
    for (let tau = minTau + 1; tau < maxTau; tau++) if (d[tau] < d[best]) best = tau;
  }
  if (d[best] > MAX_APERIODICITY) return null;

  // Ajuste fino entre duas amostras.
  const a = d[best - 1];
  const b = d[best];
  const c = d[best + 1];
  const curve = a + c - 2 * b;
  const shift = curve > 0 ? (a - c) / (2 * curve) : 0;
  return sampleRate / (best + Math.max(-0.5, Math.min(0.5, shift)));
}
