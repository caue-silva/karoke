/**
 * Regras da nota. Pode mudar os números à vontade: a nota usa sempre este arquivo.
 * Em cada critério, "ruim" vale 0 e "bom" vale o máximo; no meio, é proporcional.
 */
export const SCORE = {
  /** Quanto cada critério pesa. Não precisa somar 1, o cálculo ajusta. */
  weights: { pitch: 0.4, steadiness: 0.2, presence: 0.25, energy: 0.15 },

  /** Afinação: distância média até a nota musical mais próxima, em cents (100 cents = 1 semitom). */
  pitchCents: { bad: 26, good: 7 },
  /** Firmeza: quanto a voz balança dentro de cada nota, em cents. */
  wobbleCents: { bad: 36, good: 10 },
  /** Firmeza: parte da voz que forma notas sustentadas (0 a 1). */
  sustained: { bad: 0.3, good: 0.8 },
  /** Presença: tempo cantando dividido pela duração da música. Introdução e solos já estão descontados aqui. */
  presence: { bad: 0.02, good: 0.32 },
  /** Energia: volume da voz acima do som ambiente, em decibéis. */
  loudnessDb: { bad: 6, good: 26 },
  /** Energia: variação do volume, em decibéis. Menor = mais constante. */
  variationDb: { bad: 22, good: 9 },

  /** Menor que 1 deixa a nota mais generosa (é festa!). 1 = sem ajuda. */
  generosity: 0.85,
  /** Com menos segundos de voz do que isto, fica sem nota ("Cantou de coração!"). */
  minVoiceSeconds: 8,
};

/** Frase por faixa de nota, da maior para a menor. */
export const PHRASES: { min: number; text: string }[] = [
  { min: 90, text: "Pode largar o emprego!" },
  { min: 80, text: "Que voz! A festa parou para ouvir." },
  { min: 70, text: "Cantou bonito!" },
  { min: 60, text: "Mandou muito bem!" },
  { min: 45, text: "Tem futuro! Cante mais uma." },
  { min: 25, text: "Valeu a coragem!" },
  { min: 0, text: "O importante é se divertir!" },
];

export const NO_SCORE_PHRASE = "Cantou de coração!";

export function phraseFor(score: number) {
  return (PHRASES.find((p) => score >= p.min) ?? PHRASES[PHRASES.length - 1]).text;
}
