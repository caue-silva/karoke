import { LOWERCASE_WORDS, REMOVE_BRACKETS_WITH, REMOVE_TERMS } from "@/config/title-cleanup";

export type ParsedTitle = { artist: string; title: string };
export type TitleFormat = "artist-title" | "title-artist";

/** Tira acentos e deixa minúsculo, mantendo o mesmo tamanho da string. */
function fold(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Remove um termo onde quer que apareça (ignorando acento e maiúsculas), só em palavra inteira. */
function removeTerm(text: string, term: string) {
  // Trabalha em NFC para cada letra ocupar uma posição e os índices baterem.
  let out = text.normalize("NFC");
  const folded = fold(out);
  const re = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^a-z0-9])`, "g");
  let m: RegExpExecArray | null;
  const cuts: Array<[number, number]> = [];
  while ((m = re.exec(folded))) {
    const start = m.index + m[1].length;
    cuts.push([start, start + term.length]);
  }
  for (let i = cuts.length - 1; i >= 0; i--) {
    const [a, b] = cuts[i];
    out = out.slice(0, a) + " " + out.slice(b);
  }
  return out;
}

function removeNoisyBrackets(text: string) {
  return text.replace(/[([{【]([^)\]}】]*)[)\]}】]/g, (whole, inner: string) => {
    const f = ` ${fold(inner)} `;
    return REMOVE_BRACKETS_WITH.some((w) => f.includes(w)) ? " " : whole;
  });
}

function tidy(s: string) {
  return s
    .replace(/\s*[([{]\s*[)\]}]\s*/g, " ") // parênteses que ficaram vazios
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—|•:,.;/]+|[\s\-–—|•:,;/]+$/g, "")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
}

function isAllCaps(s: string) {
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length > 2 && letters === letters.toLocaleUpperCase("pt-BR");
}

/** "EVIDÊNCIAS DE AMOR" -> "Evidências de Amor" (só mexe se estiver tudo em maiúsculas). */
export function fixCase(s: string) {
  if (!isAllCaps(s)) return s;
  return s
    .toLocaleLowerCase("pt-BR")
    .split(" ")
    .map((w, i) => {
      if (i > 0 && LOWERCASE_WORDS.includes(fold(w))) return w;
      return w.replace(/^(\P{L}*)(\p{L})/u, (_, pre: string, ch: string) => pre + ch.toLocaleUpperCase("pt-BR"));
    })
    .join(" ");
}

export function cleanTitle(raw: string) {
  let s = raw.normalize("NFC");
  s = s.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, ""); // caracteres invisíveis
  s = s.replace(/#[\p{L}\p{N}_]+/gu, " "); // hashtags
  s = s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, " "); // emojis
  s = removeNoisyBrackets(s);
  for (const term of REMOVE_TERMS) s = removeTerm(s, term);
  return tidy(s);
}

const SEPARATORS = [" - ", " – ", " — ", " -", "- ", " ~ ", ": "];

/** Separa um título bagunçado de vídeo em artista e música. */
export function parseTitle(raw: string, format: TitleFormat = "artist-title"): ParsedTitle {
  // Pedaços separados por "|" ou "•" costumam ser nome do canal ou enfeite.
  const segments = raw
    .split(/\s[|•]\s|\s\/\/\s/)
    .map(cleanTitle)
    .filter(Boolean);
  const main =
    segments.find((seg) => SEPARATORS.some((sep) => seg.includes(sep))) ?? segments[0] ?? cleanTitle(raw);

  for (const sep of SEPARATORS) {
    const idx = main.indexOf(sep);
    if (idx > 0) {
      const left = tidy(main.slice(0, idx));
      const right = tidy(main.slice(idx + sep.length));
      if (left && right) {
        const [artist, title] = format === "artist-title" ? [left, right] : [right, left];
        return { artist: fixCase(artist), title: fixCase(title) };
      }
    }
  }
  return { artist: "", title: fixCase(tidy(main)) || tidy(raw) };
}
