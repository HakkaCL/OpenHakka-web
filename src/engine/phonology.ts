import {
  applySandhi as hakkaApplySandhi,
  formatSyllable as hakkaFormatSyllable,
  getDialect as hakkaGetDialect,
  listSandhiDialects as hakkaListSandhiDialects,
  parseSyllable as hakkaParseSyllable,
  type Syllable as HakkaSyllable,
} from "@hakkacl/hakka";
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
  hkilang: { zh: "HKILANG 調符", zhHans: "HKILANG 调符", en: "HKILANG Diacritic" },
  hkilang_numeric: { zh: "HKILANG 數字", zhHans: "HKILANG 数字", en: "HKILANG 1–6" },
};

export type NotationFamilyId = "hpp" | "ipa" | "hkilang" | "gd";

export interface NotationStyleOption {
  mode: NotationMode;
  zh: string;
  zhHans: string;
  en: string;
  sample: string;
}

export interface NotationFamily {
  id: NotationFamilyId;
  zh: string;
  zhHans: string;
  en: string;
  styles: NotationStyleOption[];
}

export const NOTATION_FAMILIES: NotationFamily[] = [
  {
    id: "hpp",
    zh: "擴展客拼 (H++)",
    zhHans: "扩展客拼 (H++)",
    en: "H++",
    styles: [
      { mode: "hpp", zh: "數字調類", zhHans: "数字调类", en: "Numeric", sample: "bod7" },
      { mode: "hpp_diacritic", zh: "調符", zhHans: "调符", en: "Diacritic", sample: "bodˋ" },
      { mode: "toneless", zh: "無調", zhHans: "无调", en: "Toneless", sample: "bod" },
    ],
  },
  {
    id: "ipa",
    zh: "國際音標 (IPA)",
    zhHans: "国际音标 (IPA)",
    en: "IPA",
    styles: [
      { mode: "ipa", zh: "寬式調類", zhHans: "宽式调类", en: "Broad", sample: "pɔt7" },
      { mode: "ipa_value", zh: "五度調值", zhHans: "五度调值", en: "Values", sample: "pɔt¹" },
      { mode: "ipa_chao", zh: "趙元任調號", zhHans: "赵元任调号", en: "Chao", sample: "pɔt˩" },
      { mode: "ipa_narrow", zh: "嚴式", zhHans: "严式", en: "Narrow", sample: "pɔt̚¹" },
    ],
  },
  {
    id: "hkilang",
    zh: "香港客拼 (HKILANG)",
    zhHans: "香港客拼 (HKILANG)",
    en: "HKILANG",
    styles: [
      { mode: "hkilang", zh: "調符式", zhHans: "调符式", en: "Diacritic", sample: "bŏt" },
      { mode: "hkilang_numeric", zh: "數字式 1–6", zhHans: "数字式 1–6", en: "Numeric 1–6", sample: "bot5" },
    ],
  },
  {
    id: "gd",
    zh: "廣東 1960",
    zhHans: "广东 1960",
    en: "GD 1960",
    styles: [
      { mode: "gd", zh: "廣東 1960", zhHans: "广东 1960", en: "GD 1960", sample: "bod5" },
    ],
  },
];

export function getNotationFamily(mode: NotationMode): NotationFamily {
  return (
    NOTATION_FAMILIES.find((f) => f.styles.some((s) => s.mode === mode)) ??
    NOTATION_FAMILIES[0]
  );
}

export function formatNotationLabel(mode: NotationMode, locale: Locale): string {
  const entry = NOTATION_LABELS[mode];
  return locale === "en" ? entry.en : locale === "zh-Hans" ? entry.zhHans : entry.zh;
}

export interface ParsedHpp {
  onset: string;
  rime: string;
  nasalized: boolean;
  tone: string;
  raw: string;
}

const resolvedSlugCache = new Map<string, string>();

export function resolveDialectSlug(slug: string): string {
  const key = slug || "huiyang";
  const cached = resolvedSlugCache.get(key);
  if (cached) return cached;
  let resolved = "huiyang";
  try {
    resolved = hakkaGetDialect(key).slug;
  } catch {
    resolved = "huiyang";
  }
  resolvedSlugCache.set(key, resolved);
  return resolved;
}

const SANDHI_DIALECTS = hakkaListSandhiDialects();

/** True when `@hakkacl/hakka` encodes active tone sandhi rules for this dialect. */
export function hasActiveSandhi(dialectSlug: string): boolean {
  const resolved = resolveDialectSlug(dialectSlug);
  return resolved in SANDHI_DIALECTS && resolved !== "dabu-baihou";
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

export function parseHpp(syl: string, dialectSlug = "huiyang"): ParsedHpp {
  const trimmed = syl.trim();
  if (!trimmed) {
    return { onset: "", rime: "", nasalized: false, tone: "", raw: syl };
  }
  try {
    const parsed = hakkaParseSyllable(trimmed, "hpp", resolveDialectSlug(dialectSlug));
    const rime = `${parsed.medial}${parsed.nucleus}${parsed.coda}`;
    return {
      onset: parsed.onset,
      rime,
      nasalized: parsed.nasalized,
      tone: parsed.tone,
      raw: syl,
    };
  } catch {
    const { base, tone } = splitTone(trimmed);
    return { onset: "", rime: base, nasalized: false, tone, raw: syl };
  }
}

export function applyNlFuzzy(syl: string): string {
  const s = syl.trim();
  if (!s) return s;
  if (s.startsWith("n") && !s.startsWith("ng") && !s.startsWith("nj") && !/^n[\d*]*$/.test(s)) {
    return "l" + s.slice(1);
  }
  return s;
}

function applyToneValueOverride(
  parsed: HakkaSyllable,
  dialectSlug: string,
  resolved: string,
  toneValues?: Record<string, string>,
  explicitToneValue?: string,
): HakkaSyllable {
  if (explicitToneValue) {
    return parsed.withToneValue(explicitToneValue, parsed.tone);
  }
  if (resolved === "meixian") {
    if (parsed.tone === "1*") return parsed.withToneValue("45", parsed.tone);
    if (parsed.tone === "5*") return parsed.withToneValue("55", parsed.tone);
  }
  if (toneValues) {
    const cleanTone = parsed.tone.replace(/\*.*$/, "");
    const tv = toneValues[parsed.tone] ?? toneValues[cleanTone];
    if (tv && (!parsed.tone_value || resolved !== dialectSlug)) {
      return parsed.withToneValue(tv, parsed.tone);
    }
  }
  return parsed;
}

function formatNarrowIpa(parsed: HakkaSyllable, resolved: string): string {
  const ipaVal = hakkaFormatSyllable(parsed, "ipa_value", resolved);
  const bareSeg = hakkaFormatSyllable(parsed.withTone("", ""), "ipa", resolved);
  const seg =
    parsed.reading_mark && bareSeg.endsWith(parsed.reading_mark)
      ? bareSeg.slice(0, -parsed.reading_mark.length)
      : bareSeg;
  const suffix = ipaVal.slice(seg.length);
  let narrowSeg = seg;

  if (!parsed.is_syllabic_consonant && (parsed.medial === "i" || parsed.nucleus === "i")) {
    if (parsed.onset === "g" && narrowSeg.startsWith("k")) {
      narrowSeg = "c" + narrowSeg.slice(1);
    } else if (parsed.onset === "k" && narrowSeg.startsWith("kʰ")) {
      narrowSeg = "cʰ" + narrowSeg.slice(2);
    } else if (parsed.onset === "h" && narrowSeg.startsWith("h")) {
      narrowSeg = "ç" + narrowSeg.slice(1);
    } else if (parsed.onset === "ng" && narrowSeg.startsWith("ŋ")) {
      narrowSeg = "ȵ" + narrowSeg.slice(1);
    }
  }
  if (parsed.coda === "b" || parsed.coda === "d" || parsed.coda === "g") {
    narrowSeg += "\u031a";
  }
  return narrowSeg + suffix;
}

export function formatHppSyllable(
  rawSyllable: string,
  mode: NotationMode,
  dialectSlug = "huiyang",
  nlFuzzy = false,
  toneValues?: Record<string, string>,
  explicitToneValue?: string,
): string {
  const syl = nlFuzzy ? applyNlFuzzy(rawSyllable.trim()) : rawSyllable.trim();
  if (!syl) return "";
  if (mode === "hpp") return syl;
  if (mode === "toneless") return stripTone(syl);

  const resolved = resolveDialectSlug(dialectSlug);
  let parsed: HakkaSyllable;
  try {
    parsed = hakkaParseSyllable(syl, "hpp", resolved);
  } catch {
    return syl;
  }

  parsed = applyToneValueOverride(parsed, dialectSlug, resolved, toneValues, explicitToneValue);

  if (mode === "ipa_narrow") {
    return formatNarrowIpa(parsed, resolved);
  }
  if (
    mode === "hpp_diacritic" ||
    mode === "ipa" ||
    mode === "ipa_value" ||
    mode === "ipa_chao" ||
    mode === "gd" ||
    mode === "hkilang" ||
    mode === "hkilang_numeric"
  ) {
    return hakkaFormatSyllable(parsed, mode, resolved);
  }
  return syl;
}

const FORMAT_SEQ_CACHE_MAX = 2000;
const formatSeqCache = new Map<string, string>();
const toneValueIds = new WeakMap<object, number>();
let nextToneValueId = 1;

function getToneValuesId(tv?: Record<string, string>): number {
  if (!tv) return 0;
  let id = toneValueIds.get(tv);
  if (id === undefined) {
    id = nextToneValueId++;
    toneValueIds.set(tv, id);
  }
  return id;
}

export function formatHppSequence(
  text: string,
  mode: NotationMode,
  dialectSlug = "huiyang",
  options?: { nlFuzzy?: boolean; sandhi?: boolean; chars?: string; toneValues?: Record<string, string> },
): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const nlFuzzy = options?.nlFuzzy ?? false;
  const sandhi = options?.sandhi ?? false;
  if (mode === "hpp" && !nlFuzzy && !sandhi) {
    return trimmed;
  }
  const tvId = getToneValuesId(options?.toneValues);
  const cacheKey = `${mode}|${dialectSlug}|${nlFuzzy ? 1 : 0}|${sandhi ? 1 : 0}|${options?.chars ?? ""}|${tvId}|${trimmed}`;
  const cached = formatSeqCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const origTokens = trimmed.split(/\s+/);
  const overrides = new Map<number, { hpp: string; toneValue?: string }>();

  if (sandhi && hasActiveSandhi(dialectSlug)) {
    try {
      const resolved = resolveDialectSlug(dialectSlug);
      const res = hakkaApplySandhi(trimmed, { dialect: resolved, chars: options?.chars });
      for (const ch of res.changes) {
        const updated = res.syllables[ch.index];
        const orig = origTokens[ch.index];
        if (!updated || !orig) continue;
        if (updated.hpp !== orig) {
          overrides.set(ch.index, {
            hpp: updated.hpp,
            toneValue: updated.tone_value || undefined,
          });
        } else if (updated.tone_value) {
          overrides.set(ch.index, {
            hpp: `${updated.base}${updated.tone}*`,
            toneValue: updated.tone_value,
          });
        }
      }
    } catch {
      // Leave original sequence untouched if user input contains unparseable tokens.
    }
  }

  const formatted = origTokens
    .map((s, idx) => {
      const ov = overrides.get(idx);
      return formatHppSyllable(
        ov?.hpp ?? s,
        mode,
        dialectSlug,
        nlFuzzy,
        options?.toneValues,
        ov?.toneValue,
      );
    })
    .join(" ");

  if (formatSeqCache.size >= FORMAT_SEQ_CACHE_MAX) {
    formatSeqCache.clear();
  }
  formatSeqCache.set(cacheKey, formatted);
  return formatted;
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

const TAIWAN_TAG_TO_SLUG: Record<string, string> = {
  四: "tw-sixian",
  南: "tw-nansixian",
  海: "tw-hailu",
  大: "tw-dabu",
  平: "tw-raoping",
  安: "tw-zhaoan",
};

const TAIWAN_PITCH_TO_CLASS: Record<string, Record<string, string>> = {
  四: { "24": "1", "11": "2", "31": "3", "55": "5", "2": "7", "5": "8", "53": "5" },
  南: { "24": "1", "11": "2", "31": "3", "55": "5", "2": "7", "5": "8", "53": "5" },
  海: { "53": "1", "55": "2", "24": "3", "11": "5", "33": "6", "5": "7", "2": "8" },
  大: { "33": "1", "113": "2", "31": "3", "53": "5", "21": "7", "54": "8", "35": "01", "55": "5" },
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
  const twSlug = TAIWAN_TAG_TO_SLUG[dialectTag] ?? "tw-sixian";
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
      syls.push(formatHppSyllable(base + toneClass, mode, twSlug, nlFuzzy, undefined, pitchVal));
    }
    return syls.length > 0 ? syls.join(" ") : part.trim();
  });
  return matchedAny ? convertedParts.join(" / ") : rawReading;
}

export interface MoeReadingPart {
  reading: string;
  marker?: "文" | "白";
}

/** Split slash-separated MOE readings without dropping source 文/白 markers. */
export function splitMoeReadingMarkers(raw: string): MoeReadingPart[] {
  return raw.split("/").map((part) => {
    const trimmed = part.trim();
    const match = /^(.*?)([文白])$/.exec(trimmed);
    return match
      ? { reading: match[1].trim(), marker: match[2] as "文" | "白" }
      : { reading: trimmed };
  });
}

const CERT_DIALECT_TO_SLUG: Record<string, string> = {
  四縣: "tw-sixian",
  海陸: "tw-hailu",
  大埔: "tw-dabu",
  饒平: "tw-raoping",
  詔安: "tw-zhaoan",
};

const CERT_ZHUOLAN_RAOPING_OPEN: Record<string, [string, string]> = {
  "ˇ": ["1", "11"],
  "ˋ": ["2", "53"],
  "^": ["3", "31"],
  "": ["5", "55"],
  "ˊ": ["5", "24"],
};

const CERT_ZHUOLAN_RAOPING_CHECKED: Record<string, [string, string]> = {
  "ˋ": ["7", "2"],
  "": ["8", "5"],
};

const CERT_FORMAT_CACHE_MAX = 2000;
const certFormatCache = new Map<string, string>();

/**
 * Convert a 115年度 Hakka Cert verbatim diacritic reading (e.g. `ng ngiugˋ【ngˋ ngiugˋ】`)
 * into any target notation without mutating stored data.
 */
export function formatHakkaCertReading(
  dialect: string,
  rawReading: string,
  mode: NotationMode,
  nlFuzzy = false,
): string {
  if (!rawReading) return "";
  const cacheKey = `${mode}|${nlFuzzy ? 1 : 0}|${dialect}|${rawReading}`;
  const cached = certFormatCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const baseSlug = CERT_DIALECT_TO_SLUG[dialect] ?? "tw-sixian";
  const segments = rawReading.split(/(【[^】]*】)/g);
  const converted = segments
    .map((seg) => {
      if (!seg) return seg;
      const inBracket = seg.startsWith("【");
      const slug = dialect === "四縣" && inBracket ? "tw-nansixian" : baseSlug;
      return seg.replace(/([A-Za-z]+)([ˊˋˇ+^\u02c6]?)/g, (match, letters: string, rawMark: string) => {
        const base = letters.toLowerCase();
        const mark = rawMark === "\u02c6" ? "^" : rawMark;

        if (dialect === "饒平" && inBracket) {
          if (mode === "hpp_diacritic") {
            return (nlFuzzy ? applyNlFuzzy(base) : base) + mark;
          }
          const isChecked = /[bd]$/.test(base) || (base.endsWith("g") && !base.endsWith("ng"));
          const mapped = isChecked
            ? CERT_ZHUOLAN_RAOPING_CHECKED[mark]
            : CERT_ZHUOLAN_RAOPING_OPEN[mark];
          if (!mapped) return match;
          const [toneClass, pitchVal] = mapped;
          return formatHppSyllable(base + toneClass, mode, "tw-raoping", nlFuzzy, undefined, pitchVal);
        }

        try {
          const parsed = hakkaParseSyllable(base + mark, "hpp_diacritic", slug);
          return formatHppSyllable(
            parsed.hpp,
            mode,
            slug,
            nlFuzzy,
            undefined,
            parsed.tone_value || undefined,
          );
        } catch {
          return match;
        }
      });
    })
    .join("");

  if (certFormatCache.size >= CERT_FORMAT_CACHE_MAX) {
    certFormatCache.clear();
  }
  certFormatCache.set(cacheKey, converted);
  return converted;
}

const TONE_CLASS_DESC: Record<string, { zhHant: string; zhHans: string; en: string }> = {
  "0": { zhHant: "輕聲", zhHans: "轻声", en: "Neutral" },
  "01": { zhHant: "超陰平", zhHans: "超阴平", en: "Extra" },
  "1": { zhHant: "陰平", zhHans: "阴平", en: "Yin Ping" },
  "2": { zhHant: "陽平", zhHans: "阳平", en: "Yang Ping" },
  "3": { zhHant: "上聲", zhHans: "上声", en: "Shang" },
  "4": { zhHant: "上聲", zhHans: "上声", en: "Shang" },
  "5": { zhHant: "去聲", zhHans: "去声", en: "Qu" },
  "6": { zhHant: "陽去", zhHans: "阳去", en: "Yang Qu" },
  "7": { zhHant: "陰入", zhHans: "阴入", en: "Yin Ru" },
  "8": { zhHant: "陽入", zhHans: "阳入", en: "Yang Ru" },
};

/** Format one form's tone class and citation-tone value without deduplicating. */
export function formatFormTone(
  toneClass: string,
  toneContour: string,
  toneValues: Record<string, string>,
  locale: Locale = "zh-Hant",
): string {
  const cleanTone = toneClass.trim();
  const entry = TONE_CLASS_DESC[cleanTone];
  const value = (toneContour || toneValues[cleanTone] || "").trim();
  if (!entry) return value;
  const label =
    cleanTone === "5" && toneValues["6"]
      ? locale === "en"
        ? "Yin Qu"
        : locale === "zh-Hans"
          ? "阴去"
          : "陰去"
      : locale === "en"
        ? entry.en
        : locale === "zh-Hans"
          ? entry.zhHans
          : entry.zhHant;
  return value ? `${label} ${value}` : label;
}

/**
 * Format only the tone class(es) and Chao pitch value(s) actually realized by a
 * character's reading(s) in a given dialect (e.g. `陰入 [1]`, `陽平 [11] · 去聲 [52]`).
 */
export function describeReadingTones(
  readings: string[],
  toneValues: Record<string, string>,
  locale: Locale = "zh-Hant",
): string {
  const hasTone6 = Boolean(toneValues["6"]);
  const seen = new Set<string>();
  const out: string[] = [];

  for (const reading of readings) {
    const cleanTone = splitTone(reading).tone.replace(/\*.*$/, "");
    if (!cleanTone) continue;
    const entry = TONE_CLASS_DESC[cleanTone];
    if (!entry) continue;
    let label =
      cleanTone === "5" && hasTone6
        ? locale === "en"
          ? "Yin Qu"
          : locale === "zh-Hans"
            ? "阴去"
            : "陰去"
        : locale === "en"
          ? entry.en
          : locale === "zh-Hans"
            ? entry.zhHans
            : entry.zhHant;
    const tv = toneValues[cleanTone];
    if (tv) label = `${label} [${tv}]`;
    if (!seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  }

  return out.join(" · ");
}

const cldfSlugCache = new Map<string, string>();

/** Resolve a CLDF variety entry to its closest `@hakkacl/hakka` dialect slug. */
export function resolveCldfDialectSlug(variety: { id: string; name: string }): string {
  const key = `${variety.id}\0${variety.name}`;
  const cached = cldfSlugCache.get(key);
  if (cached) return cached;

  const candidates = [
    variety.id,
    variety.name,
    variety.name ? `mcp:${variety.name}` : "",
    variety.name.replace(/（.*）$/, ""),
    variety.id.replace(/-\d{4}$/, ""),
  ];
  let resolved = "huiyang";
  for (const cand of candidates) {
    if (!cand) continue;
    try {
      resolved = hakkaGetDialect(cand).slug;
      break;
    } catch {
      // Try next candidate.
    }
  }
  cldfSlugCache.set(key, resolved);
  return resolved;
}

const CLDF_FORMAT_CACHE_MAX = 4000;
const cldfFormatCache = new Map<string, string>();

/** Convert a CLDF IPA reading into any target notation, preserving exact broad IPA when `mode === "ipa"` and `!nlFuzzy`. */
export function formatCldfReading(
  rawVal: string,
  rawIpa: string,
  variety: { id: string; name: string },
  mode: NotationMode,
  nlFuzzy = false,
): string {
  const src = (rawVal || rawIpa).trim();
  if (!src) return "";
  if (mode === "ipa" && !nlFuzzy) return src;

  const cacheKey = `${mode}|${nlFuzzy ? 1 : 0}|${variety.id}|${variety.name}|${src}`;
  const cached = cldfFormatCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const slug = resolveCldfDialectSlug(variety);
  let result = src;
  try {
    const parsed = hakkaParseSyllable(src, "ipa", slug);
    result = formatHppSyllable(
      parsed.hpp,
      mode,
      slug,
      nlFuzzy,
      undefined,
      parsed.tone_value || undefined,
    );
  } catch {
    result = src;
  }

  if (cldfFormatCache.size >= CLDF_FORMAT_CACHE_MAX) {
    cldfFormatCache.clear();
  }
  cldfFormatCache.set(cacheKey, result);
  return result;
}

const HIST_JIAYING_TONE_VALUES: Record<string, string> = {
  "1": "44",
  "2": "11",
  "3": "31",
  "5": "52",
  "7": "1",
  "8": "5",
};

/**
 * Format a historical dictionary H++ reading (possibly with `" / "` variants)
 * into the active notation using historical Jiaying/Meixian tone values.
 */
export function formatHistLexReading(
  hpp: string,
  mode: NotationMode,
  nlFuzzy = false,
): string {
  const trimmed = hpp.trim();
  if (!trimmed) return "";
  return trimmed
    .split("/")
    .map((branch) =>
      formatHppSequence(branch.trim(), mode, "meixian", {
        nlFuzzy,
        toneValues: HIST_JIAYING_TONE_VALUES,
      }),
    )
    .filter(Boolean)
    .join(" / ");
}
