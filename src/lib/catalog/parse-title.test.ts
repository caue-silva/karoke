import { describe, expect, it } from "vitest";
import { parseTitle, cleanTitle } from "./parse-title";

describe("parseTitle", () => {
  const cases: Array<[string, "artist-title" | "title-artist", string, string]> = [
    ["Chitãozinho e Xororó - Evidências (KARAOKE VERSION)", "artist-title", "Chitãozinho e Xororó", "Evidências"],
    ["Evidências - Chitãozinho & Xororó | Karaokê", "title-artist", "Chitãozinho & Xororó", "Evidências"],
    ["KARAOKÊ - Zezé Di Camargo e Luciano - É o Amor", "artist-title", "Zezé Di Camargo e Luciano", "É o Amor"],
    ["Marília Mendonça - Infiel [Playback com Letra]", "artist-title", "Marília Mendonça", "Infiel"],
    ["Tim Maia - Gostava Tanto de Você (Versão Karaokê) #karaoke", "artist-title", "Tim Maia", "Gostava Tanto de Você"],
    ["ROBERTO CARLOS - DETALHES (KARAOKE)", "artist-title", "Roberto Carlos", "Detalhes"],
    ["Bohemian Rhapsody - Queen (Karaoke Version)", "title-artist", "Queen", "Bohemian Rhapsody"],
    ["Raça Negra – Cheia de Manias – Videokê", "artist-title", "Raça Negra", "Cheia de Manias"],
    ["Fábio Jr. - Alma Gêmea 🎤 Karaokê HD", "artist-title", "Fábio Jr.", "Alma Gêmea"],
    ["Legião Urbana - Tempo Perdido (Ao Vivo) (Karaokê)", "artist-title", "Legião Urbana", "Tempo Perdido (Ao Vivo)"],
    // Títulos reais dos canais configurados
    ["⭐ Recomeçar - Restart (Karaokê Version) (Cover)", "title-artist", "Restart", "Recomeçar"],
    ["⭐ Apaixonadinha - Marília Mendonça & Léo Santana (Karaokê Version) (Cover)", "title-artist", "Marília Mendonça & Léo Santana", "Apaixonadinha"],
    ["⭐ Um Erro 🥝🍉 - Mundo Torajo (Karaokê Version) (Cover)", "title-artist", "Mundo Torajo", "Um Erro"],
    ["Karaokê - Temporal de Amor - Leandro e Leonardo", "title-artist", "Leandro e Leonardo", "Temporal de Amor"],
    ["Karaokê - Desculpe, Mas Eu Vou Chorar - Leandro e Leonardo", "title-artist", "Leandro e Leonardo", "Desculpe, Mas Eu Vou Chorar"],
    ["Lauren Alaina ft. Chase Matthew - All My Exes (Karaoke Version)", "artist-title", "Lauren Alaina ft. Chase Matthew", "All My Exes"],
    ["Quinze - Cúmplices de Um Resgate (Mafe Peccin) \u200e (Karaokê Version)", "title-artist", "Cúmplices de Um Resgate (Mafe Peccin)", "Quinze"],
    ["twenty one pilots - Drag Path (Karaoke Version)", "artist-title", "twenty one pilots", "Drag Path"],
  ];

  it.each(cases)("%s", (raw, format, artist, title) => {
    expect(parseTitle(raw, format)).toEqual({ artist, title });
  });

  it("sem separador vira só a música", () => {
    expect(parseTitle("Asa Branca karaokê")).toEqual({ artist: "", title: "Asa Branca" });
  });

  it("não corta palavras que só contêm um termo", () => {
    expect(cleanTitle("Versões de Mim")).toBe("Versões de Mim");
    expect(cleanTitle("Shadow (Karaoke)")).toBe("Shadow");
  });
});
