/**
 * Termos tirados dos títulos dos vídeos antes de separar artista e música.
 * Escreva sem acento e em minúsculas; a comparação ignora acentos.
 * Frases mais longas primeiro.
 */
export const REMOVE_TERMS = [
  "karaoke version",
  "versao karaoke",
  "karaoke oficial",
  "official karaoke",
  "videoke",
  "videoke",
  "karaoke",
  "karaoque",
  "playback",
  "play back",
  "versao",
  "version",
  "com letra",
  "letra na tela",
  "instrumental",
  "sing along",
  "lyrics",
  "full hd",
  "hd",
  "4k",
];

/**
 * Se um trecho entre parênteses ou colchetes contiver uma destas palavras,
 * o trecho inteiro sai do título. Ex.: "(KARAOKE VERSION)", "[Playback com Letra]".
 */
export const REMOVE_BRACKETS_WITH = [
  "karaok",
  "videok",
  "playback",
  "play back",
  "versao",
  "version",
  "letra",
  "instrumental",
  "lyrics",
  "tom ",
  "hd",
  "4k",
  "oficial",
  "official",
  "cover",
];

/** Palavras que ficam em minúsculas quando um título todo em MAIÚSCULAS é arrumado. */
export const LOWERCASE_WORDS = ["e", "de", "da", "do", "das", "dos", "a", "o", "as", "os", "em", "no", "na", "nos", "nas", "com", "para", "pra", "por", "um", "uma", "y", "la", "el", "the", "of"];
