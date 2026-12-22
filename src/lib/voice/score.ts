import { SCORE } from "@/config/score";

/** Uma medida do microfone. */
export type Frame = {
  /** Duração desta medida, em segundos. */
  dt: number;
  db: number;
  hz: number | null;
};

export type ScoreDetail = {
  pitch: number;
  steadiness: number;
  presence: number;
  energy: number;
  voiceSeconds: number;
};
export type ScoreResult = { score: number | null; detail: ScoreDetail };

/** 0 em "bad", 1 em "good", proporcional no meio (funciona nos dois sentidos). */
function ramp(x: number, r: { bad: number; good: number }) {
  return Math.max(0, Math.min(1, (x - r.bad) / (r.good - r.bad)));
}

function quantile(sorted: number[], q: number) {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0;
}

/** Volume a partir do qual o som conta como voz, e não como a música da TV ao fundo. */
export function voiceGateDb(dbs: number[]) {
  const floor = quantile([...dbs].sort((a, b) => a - b), 0.15);
  // Entre -48 (silêncio digital não conta) e -28 (quem canta sem parar não vira "fundo").
  return Math.max(-48, Math.min(-28, floor + 8));
}

type Note = { cents: number[]; seconds: number };

/** Junta medidas seguidas na mesma altura: cada grupo é uma nota sustentada. */
function groupNotes(frames: Frame[], gate: number): Note[] {
  const notes: Note[] = [];
  let cur: Note | null = null;
  let mean = 0;
  const close = () => {
    if (cur && cur.seconds >= 0.15 && cur.cents.length >= 3) notes.push(cur);
    cur = null;
  };
  for (const f of frames) {
    if (f.hz === null || f.db < gate) {
      close();
      continue;
    }
    const c = 1200 * Math.log2(f.hz / 440);
    if (cur && Math.abs(c - mean) > 80) close();
    if (!cur) {
      cur = { cents: [], seconds: 0 };
      mean = c;
    }
    const note: Note = cur;
    note.cents.push(c);
    note.seconds += f.dt;
    mean += (c - mean) / note.cents.length;
  }
  close();
  return notes;
}

export function scoreSong(frames: Frame[], durationSeconds: number | null, cfg = SCORE): ScoreResult {
  const total = frames.reduce((s, f) => s + f.dt, 0);
  const gate = voiceGateDb(frames.map((f) => f.db));
  const voiced = frames.filter((f) => f.hz !== null && f.db >= gate);
  const voiceSeconds = voiced.reduce((s, f) => s + f.dt, 0);
  const empty = { pitch: 0, steadiness: 0, presence: 0, energy: 0, voiceSeconds: Math.round(voiceSeconds) };
  if (voiceSeconds < cfg.minVoiceSeconds) return { score: null, detail: empty };

  const notes = groupNotes(frames, gate);
  const noteSeconds = notes.reduce((s, n) => s + n.seconds, 0);

  let pitch = 0;
  let steadiness = 0;
  if (noteSeconds > 0) {
    const centers = notes.map((n) => ({ c: quantile([...n.cents].sort((a, b) => a - b), 0.5), w: n.seconds }));
    // Alguns vídeos estão um pouco acima ou abaixo do tom padrão: descobre esse desvio e desconta.
    let x = 0;
    let y = 0;
    for (const { c, w } of centers) {
      x += w * Math.cos((2 * Math.PI * c) / 100);
      y += w * Math.sin((2 * Math.PI * c) / 100);
    }
    const offset = (Math.atan2(y, x) * 100) / (2 * Math.PI);
    const off = centers.reduce((s, { c, w }) => {
      const r = c - offset;
      return s + w * Math.abs(r - 100 * Math.round(r / 100));
    }, 0);
    pitch = ramp(off / noteSeconds, cfg.pitchCents);

    const wobble = notes.reduce((s, n, i) => {
      const dev = n.cents.reduce((t, c) => t + Math.abs(c - centers[i].c), 0) / n.cents.length;
      return s + dev * n.seconds;
    }, 0);
    steadiness =
      0.5 * ramp(wobble / noteSeconds, cfg.wobbleCents) + 0.5 * ramp(noteSeconds / voiceSeconds, cfg.sustained);
  }

  const presence = ramp(voiceSeconds / (durationSeconds || total), cfg.presence);

  const all = frames.map((f) => f.db).sort((a, b) => a - b);
  const loud = voiced.map((f) => f.db).sort((a, b) => a - b);
  const floor = Math.max(-60, Math.min(-36, quantile(all, 0.15)));
  const energy =
    0.6 * ramp(quantile(loud, 0.5) - floor, cfg.loudnessDb) +
    0.4 * ramp(quantile(loud, 0.9) - quantile(loud, 0.1), cfg.variationDb);

  const w = cfg.weights;
  const raw =
    (w.pitch * pitch + w.steadiness * steadiness + w.presence * presence + w.energy * energy) /
    (w.pitch + w.steadiness + w.presence + w.energy);
  const pct = (v: number) => Math.round(v * 100);
  return {
    score: Math.round(100 * Math.pow(raw, cfg.generosity)),
    detail: {
      pitch: pct(pitch),
      steadiness: pct(steadiness),
      presence: pct(presence),
      energy: pct(energy),
      voiceSeconds: Math.round(voiceSeconds),
    },
  };
}
