import type { Locale, NotationMode } from "../types";

export const NOTATION_LABELS: Record<NotationMode, { zh: string; zhHans: string; en: string }> = {
  hpp: { zh: "擴展客拼", zhHans: "扩展客拼", en: "H++ (Numeric)" },
  hpp_diacritic: { zh: "客拼調符", zhHans: "客拼调符", en: "H++ Diacritic" },
  toneless: { zh: "無調客拼", zhHans: "无调客拼", en: "Toneless" },
  ipa: { zh: "寬式 IPA", zhHans: "宽式 IPA", en: "Broad IPA" },
  ipa_narrow: { zh: "嚴式 IPA", zhHans: "严式 IPA", en: "Narrow IPA" },
  ipa_value: { zh: "IPA 調值", zhHans: "IPA 调值", en: "IPA Values" },
  ipa_chao: { zh: "趙元任調號", zhHans: "赵元任调号", en: "Chao Letters" },
  gd: { zh: "廣東 1960", zhHans: "广东 1960", en: "GD 1960" },
  hkilang: { zh: "HKILANG", zhHans: "HKILANG", en: "HKILANG" },
};

export function formatNotationLabel(mode: NotationMode, locale: Locale): string {
  const entry = NOTATION_LABELS[mode];
  return locale === "en" ? entry.en : locale === "zh-Hans" ? entry.zhHans : entry.zh;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
};

const CHAO_MAP: Record<string, string> = {
  "1": "˩",
  "2": "˨",
  "3": "˧",
  "4": "˦",
  "5": "˥",
};

const HUIYANG_TONE_VALUES: Record<string, string> = {
  "1": "44",
  "2": "11",
  "3": "31",
  "5": "53",
  "7": "1",
  "8": "5",
};

const HKILANG_TONE_MAP: Record<string, string> = {
  "1": "1",
  "2": "2",
  "3": "3",
  "5": "4",
  "6": "4",
  "7": "5",
  "8": "6",
};

const GD_TONE_MAP: Record<string, string> = {
  "1": "1",
  "2": "2",
  "3": "3",
  "5": "4",
  "6": "4",
  "7": "5",
  "8": "6",
};

const TONE_DIACRITICS: Record<string, string> = {
  "1": "\u0304",
  "2": "\u030c",
  "3": "\u0302",
  "5": "\u0300",
  "6": "\u0304",
  "7": "\u0301",
  "8": "\u030d",
};

const HPP_ONSETS_IPA: Array<[string, string]> = [
  ["ng", "ŋ"],
  ["zh", "tʃ"],
  ["ch", "tʃʰ"],
  ["sh", "ʃ"],
  ["rh", "ʒ"],
  ["bb", "b"],
  ["nj", "ȵ"],
  ["sl", "ɬ"],
  ["gh", "ɣ"],
  ["dd", "d"],
  ["gg", "ɡ"],
  ["zz", "dz"],
  ["jj", "dʑ"],
  ["hh", "ɦ"],
  ["hm", "hm"],
  ["hn", "hn"],
  ["th", "θ"],
  ["b", "p"],
  ["p", "pʰ"],
  ["m", "m"],
  ["f", "f"],
  ["v", "v"],
  ["d", "t"],
  ["t", "tʰ"],
  ["n", "n"],
  ["l", "l"],
  ["g", "k"],
  ["k", "kʰ"],
  ["h", "h"],
  ["z", "ts"],
  ["c", "tsʰ"],
  ["s", "s"],
  ["j", "tɕ"],
  ["q", "tɕʰ"],
  ["x", "ɕ"],
  ["r", "ʝ"],
  ["'", "ʔ"],
];

const HPP_CODAS_IPA: Array<[string, string]> = [
  ["ng", "ŋ"],
  ["m", "m"],
  ["n", "n"],
  ["b", "p"],
  ["d", "t"],
  ["g", "k"],
  ["h", "ʔ"],
];

export interface ParsedHpp {
  onset: string;
  rime: string;
  nasalized: boolean;
  tone: string;
  raw: string;
}

export function stripTone(syl: string): string {
  return syl.trim().replace(/[\d*]+$/g, "");
}

export function splitTone(syl: string): { base: string; tone: string } {
  const s = syl.trim();
  const m = /^(.+?)(\d+\*?\d*|\*)$/.exec(s);
  if (m) return { base: m[1], tone: m[2] };
  return { base: s, tone: "" };
}

export function parseHpp(syl: string): ParsedHpp {
  const { base, tone } = splitTone(syl);
  if (base === "m" || base === "n" || base === "ng" || base === "v") {
    return { onset: "", rime: base, nasalized: false, tone, raw: syl };
  }
  let rest = base;
  let nasalized = false;
  if (rest.endsWith("nnh") && rest.length > 3) {
    nasalized = true;
    rest = rest.slice(0, -3) + "h";
  } else if (rest.endsWith("nn") && rest.length > 2) {
    nasalized = true;
    rest = rest.slice(0, -2);
  }
  let onset = "";
  for (const [on] of HPP_ONSETS_IPA) {
    if (rest.startsWith(on) && rest.length > on.length) {
      onset = on;
      rest = rest.slice(on.length);
      break;
    }
  }
  return { onset, rime: rest, nasalized, tone, raw: syl };
}

export function applyNlFuzzy(syl: string): string {
  const s = syl.trim();
  if (!s) return s;
  if (s.startsWith("n") && !s.startsWith("ng") && !s.startsWith("nj") && !/^n[\d*]*$/.test(s)) {
    return "l" + s.slice(1);
  }
  return s;
}

function toneSuffix(
  tone: string,
  toneValues: Record<string, string>,
  style: "class" | "value" | "chao",
  dialectSlug?: string,
): string {
  if (!tone) return "";
  if (style === "class") return tone;
  let tv = "";
  if (dialectSlug === "meixian") {
    if (tone === "1*") tv = "35";
    else if (tone === "5*") tv = "55";
  }
  if (!tv) {
    const cleanTone = tone.replace(/\*.*$/, "");
    tv = toneValues[cleanTone] || (tone.length >= 2 && /^\d+$/.test(tone) ? tone : "");
  }
  if (!tv) return tone;
  if (style === "value") return [...tv].map((c) => SUPERSCRIPT_MAP[c] ?? c).join("");
  return [...tv].map((c) => CHAO_MAP[c] ?? c).join("");
}

function toIpa(
  syl: string,
  toneValues: Record<string, string>,
  style: "class" | "value" | "chao",
  narrow: boolean,
  dialectSlug?: string,
): string {
  const { base, tone } = splitTone(syl);
  if (base === "m") return "m̩" + toneSuffix(tone, toneValues, style, dialectSlug);
  if (base === "n") return "n̩" + toneSuffix(tone, toneValues, style, dialectSlug);
  if (base === "ng") return "ŋ̍" + toneSuffix(tone, toneValues, style, dialectSlug);
  if (base === "v") return "v̩" + toneSuffix(tone, toneValues, style, dialectSlug);

  let rest = base;
  let nasalized = false;
  if (rest.endsWith("nnh") && rest.length > 3) {
    nasalized = true;
    rest = rest.slice(0, -3) + "h";
  } else if (rest.endsWith("nn") && rest.length > 2) {
    nasalized = true;
    rest = rest.slice(0, -2);
  }

  let onset = "";
  let rawOnset = "";
  for (const [k, v] of HPP_ONSETS_IPA) {
    if (rest.startsWith(k)) {
      rawOnset = k;
      onset = v;
      rest = rest.slice(k.length);
      break;
    }
  }

  let coda = "";
  for (const [k, v] of HPP_CODAS_IPA) {
    if (rest.endsWith(k) && rest.length > k.length) {
      coda = narrow && (v === "p" || v === "t" || v === "k") ? v + "\u031a" : v;
      rest = rest.slice(0, -k.length);
      break;
    }
  }

  if (narrow && rest.startsWith("i")) {
    if (rawOnset === "g") onset = "c";
    else if (rawOnset === "k") onset = "cʰ";
    else if (rawOnset === "h") onset = "ç";
    else if (rawOnset === "ng") onset = "ȵ";
  }

  const iiIpa =
    rawOnset === "zh" || rawOnset === "ch" || rawOnset === "sh" || rawOnset === "rh" ? "ʅ" : "ɿ";
  const nuc = rest
    .replace(/ii/g, iiIpa)
    .replace(/oo/g, "ɔ")
    .replace(/ee/g, "ɛ")
    .replace(/ae/g, "æ")
    .replace(/oe/g, "œ")
    .replace(/er/g, "ə");
  const mark = nasalized ? "\u0303" : "";
  return onset + nuc + mark + coda + toneSuffix(tone, toneValues, style, dialectSlug);
}

function addDiacritic(base: string, tone: string): string {
  const cleanTone = tone.replace(/\*.*$/, "");
  const mark = TONE_DIACRITICS[cleanTone];
  if (!mark) return base + tone;
  const vowelIdx = base.search(/[aeiouy]/i);
  if (vowelIdx < 0) return (base + mark).normalize("NFC");
  const rest = base.slice(vowelIdx);
  let target = vowelIdx;
  if (rest.includes("a")) target = base.indexOf("a", vowelIdx);
  else if (rest.includes("o")) target = base.indexOf("o", vowelIdx);
  else if (rest.includes("e")) target = base.indexOf("e", vowelIdx);
  else target = vowelIdx + (/[aeiouy]/i.test(base[vowelIdx + 1] ?? "") ? 1 : 0);
  return (base.slice(0, target + 1) + mark + base.slice(target + 1)).normalize("NFC");
}

function toHkilang(syl: string): string {
  const p = parseHpp(syl);
  const base = (p.onset === "'" ? "" : p.onset) + p.rime;
  const mappedBase = base
    .replace(/b$/, "p")
    .replace(/d$/, "t")
    .replace(/g$/, "k");
  const t = HKILANG_TONE_MAP[p.tone.replace(/\*.*$/, "")] ?? p.tone;
  return (p.rime === "ng" ? "ng" : mappedBase) + t;
}

function toGuangdong1960(syl: string): string {
  const p = parseHpp(syl);
  const on = p.onset === "rh" ? "r" : p.onset === "'" ? "" : p.onset;
  const rime = p.rime.replace(/ii/g, "ê");
  const t = GD_TONE_MAP[p.tone.replace(/\*.*$/, "")] ?? p.tone;
  return on + rime + (p.nasalized ? "nn" : "") + t;
}

export function formatHppSyllable(
  rawSyllable: string,
  mode: NotationMode,
  dialectSlug = "huiyang",
  nlFuzzy = false,
  toneValues?: Record<string, string>,
): string {
  const syl = nlFuzzy ? applyNlFuzzy(rawSyllable.trim()) : rawSyllable.trim();
  if (!syl) return "";
  if (mode === "hpp") return syl;
  if (mode === "toneless") return stripTone(syl);
  const tvs = toneValues && Object.keys(toneValues).length > 0 ? toneValues : HUIYANG_TONE_VALUES;
  if (mode === "ipa") return toIpa(syl, tvs, "class", false, dialectSlug);
  if (mode === "ipa_narrow") return toIpa(syl, tvs, "value", true, dialectSlug);
  if (mode === "ipa_value") return toIpa(syl, tvs, "value", false, dialectSlug);
  if (mode === "ipa_chao") return toIpa(syl, tvs, "chao", false, dialectSlug);
  if (mode === "hpp_diacritic") {
    const { base, tone } = splitTone(syl);
    return addDiacritic(base, tone);
  }
  if (mode === "hkilang") return toHkilang(syl);
  if (mode === "gd") return toGuangdong1960(syl);
  return syl;
}

function applyBasicSandhi(syllables: string[], dialectSlug: string): string[] {
  if (syllables.length < 2) return syllables;
  if (dialectSlug === "meixian") {
    return syllables.map((s, idx) => {
      if (idx === syllables.length - 1) return s;
      const { base, tone } = splitTone(s);
      const nextTone = splitTone(syllables[idx + 1]).tone.replace(/\*.*$/, "");
      if ((tone === "1" || tone === "5") && (nextTone === "2" || nextTone === "3" || nextTone === "7")) {
        return `${base}${tone}*`;
      }
      return s;
    });
  }
  return syllables;
}

export function formatHppSequence(
  text: string,
  mode: NotationMode,
  dialectSlug = "huiyang",
  options?: { nlFuzzy?: boolean; sandhi?: boolean; chars?: string; toneValues?: Record<string, string> },
): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  let tokens = trimmed.split(/\s+/);
  if (options?.sandhi) {
    tokens = applyBasicSandhi(tokens, dialectSlug);
  }
  return tokens
    .map((s) => formatHppSyllable(s, mode, dialectSlug, options?.nlFuzzy ?? false, options?.toneValues))
    .join(" ");
}

export function fuzzyPinyinKey(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[\d*'"`]+/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => {
      let x = s
        .replace(/^yi/, "i")
        .replace(/^y/, "i")
        .replace(/^wu/, "u")
        .replace(/^w/, "u")
        .replace(/^zh/, "z")
        .replace(/^ch/, "c")
        .replace(/^sh/, "s")
        .replace(/^f/, "v")
        .replace(/^rh/, "r");
      if (x.startsWith("n") && !x.startsWith("ng")) {
        x = "l" + x.slice(1);
      }
      x = x.replace(/p$/, "b").replace(/t$/, "d").replace(/k$/, "g");
      return x;
    })
    .join(" ");
}

const SUP_TO_ASCII: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
};

const TAIWAN_PITCH_TO_CLASS: Record<string, Record<string, string>> = {
  四: { "24": "1", "11": "2", "31": "3", "55": "5", "2": "7", "5": "8", "53": "5" },
  南: { "24": "1", "11": "2", "31": "3", "55": "5", "2": "7", "5": "8", "53": "5" },
  海: { "53": "1", "55": "2", "24": "3", "11": "5", "33": "6", "5": "7", "2": "8" },
  大: { "33": "1", "113": "2", "31": "3", "53": "5", "21": "7", "54": "8", "35": "1*", "55": "5" },
  平: { "11": "1", "55": "2", "53": "3", "24": "5", "2": "7", "5": "8" },
  安: { "11": "1", "53": "2", "31": "3", "55": "5", "24": "7", "43": "8" },
};

function supToAscii(s: string): string {
  return [...s].map((c) => SUP_TO_ASCII[c] ?? c).join("");
}

/** Convert a Taiwan 6-dialect verbatim reading (e.g. `bod²mung⁵⁵`) into any target notation without mutating stored data. */
export function formatMoeReading(
  dialectTag: string,
  rawReading: string,
  mode: NotationMode,
  nlFuzzy = false,
): string {
  const parts = rawReading.split("/");
  let matchedAny = false;
  const convertedParts = parts.map((part) => {
    const syls: string[] = [];
    const re = /([a-z]+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(part)) !== null) {
      matchedAny = true;
      const base = m[1].toLowerCase();
      const pitchVal = supToAscii(m[2]);
      const toneClass = TAIWAN_PITCH_TO_CLASS[dialectTag]?.[pitchVal] ?? pitchVal;
      const cleanTone = toneClass.replace(/\*.*$/, "");
      const singleToneValues: Record<string, string> = {
        [toneClass]: pitchVal,
        [cleanTone]: pitchVal,
      };
      syls.push(formatHppSyllable(base + toneClass, mode, `tw_${dialectTag}`, nlFuzzy, singleToneValues));
    }
    return syls.length > 0 ? syls.join(" ") : part.trim();
  });
  return matchedAny ? convertedParts.join(" / ") : rawReading;
}
