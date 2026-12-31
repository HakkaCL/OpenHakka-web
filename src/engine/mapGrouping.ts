import type { Locale } from "../types";

export type MapColorMode = "reading" | "initial" | "coda" | "tone";

/**
 * Canonical IPA onsets ordered longest-first so aspirated stops/affricates (`pʰ`, `tʰ`, `kʰ`, `tsʰ`, `tʃʰ`, …)
 * are strictly separated from unaspirated ones (`p`, `t`, `k`, `ts`, `tʃ`, …).
 */
const IPA_ONSETS = [
  "tʃʰ",
  "tʂʰ",
  "tɕʰ",
  "tsʰ",
  "pfʰ",
  "pʰ",
  "tʰ",
  "kʰ",
  "dz",
  "dʑ",
  "tʃ",
  "tʂ",
  "tɕ",
  "ts",
  "pf",
  "ŋ",
  "ȵ",
  "ɲ",
  "p",
  "b",
  "t",
  "d",
  "k",
  "ɡ",
  "g",
  "m",
  "n",
  "l",
  "f",
  "v",
  "ɸ",
  "s",
  "ʃ",
  "ʂ",
  "ɕ",
  "z",
  "ʒ",
  "ʐ",
  "h",
  "x",
  "ç",
  "j",
  "w",
  "ʔ",
];

export function extractInitialBucket(ipa: string): string {
  const clean = ipa.replace(/^[\d'*=\-+\s]+/, "").trim();
  if (!clean) return "∅";
  for (const on of IPA_ONSETS) {
    if (clean.startsWith(on)) {
      if (on === "ɲ") return "ȵ";
      if (on === "g") return "ɡ";
      return on;
    }
  }
  if (/^[aeiouyæøœɔɛəɨʅɿɯɪʊɑɐ]/i.test(clean)) return "∅";
  return clean[0] || "∅";
}

export function extractCodaBucket(ipa: string): string {
  const clean = ipa
    .replace(/[0-9⁰¹²³⁴⁵⁶⁷⁸⁹˩˨˧˦˥*=\-+\s]+$/g, "")
    .replace(/\u031a/g, "")
    .trim();
  if (!clean) return "∅";
  const last = clean[clean.length - 1];
  if (last === "p" || last === "t" || last === "k" || last === "ʔ") return `-${last}`;
  if (last === "m" || last === "n" || last === "ŋ") return `-${last}`;
  if (clean.includes("\u0303")) return "-Ṽ";
  return "∅";
}

const TONE_LABELS: Record<string, { zhHant: string; zhHans: string; en: string }> = {
  "0": { zhHant: "0 輕聲", zhHans: "0 轻声", en: "0 Neutral" },
  "01": { zhHant: "01 超陰平", zhHans: "01 超阴平", en: "01 Extra" },
  "1": { zhHant: "1 陰平", zhHans: "1 阴平", en: "1 Yin Ping" },
  "2": { zhHant: "2 陽平", zhHans: "2 阳平", en: "2 Yang Ping" },
  "3": { zhHant: "3 上聲", zhHans: "3 上声", en: "3 Shang" },
  "4": { zhHant: "4 陽上", zhHans: "4 阳上", en: "4 Yang Shang" },
  "5": { zhHant: "5 去聲", zhHans: "5 去声", en: "5 Qu" },
  "6": { zhHant: "6 陽去", zhHans: "6 阳去", en: "6 Yang Qu" },
  "7": { zhHant: "7 陰入", zhHans: "7 阴入", en: "7 Yin Ru" },
  "8": { zhHant: "8 陽入", zhHans: "8 阳入", en: "8 Yang Ru" },
};

export function extractToneBucket(rawVal: string, locale: Locale = "zh-Hant"): string {
  const m = /(\d+)(?:\*\d*)?$/.exec(rawVal.trim());
  if (!m) return "?";
  const cls = m[1];
  const entry = TONE_LABELS[cls];
  if (entry) {
    return locale === "en" ? entry.en : locale === "zh-Hans" ? entry.zhHans : entry.zhHant;
  }
  return cls;
}

export function classifyFormBucket(
  val: string,
  ipa: string,
  mode: MapColorMode,
  locale: Locale = "zh-Hant",
  reading = "",
): string {
  if (mode === "reading") return reading || val;
  if (mode === "coda") return extractCodaBucket(ipa || val);
  if (mode === "tone") return extractToneBucket(val, locale);
  return extractInitialBucket(ipa || val);
}
