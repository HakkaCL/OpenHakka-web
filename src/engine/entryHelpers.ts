import type { CldfVarietyMeta, GlossSource, HakkaCertEntry, Locale, MoeEntry } from "../types";
import { formatHakkaCertReading, formatMoeReading, stripTone } from "./phonology";

export interface ResolvedGlossLayers {
  primaryGlosses: GlossSource[];
  secondaryGlosses: GlossSource[];
  isEnOnlyView: boolean;
  hasSubstantiveGloss: boolean;
}

/**
 * Shared gloss stratification for WordDetailPage and CharDetailPage.
 * Keeps Grade-A curated senses first, prioritizes verbatim reference dictionaries
 * over uncurated char-level snippets when `preferVerbatimOverUnverified` is true,
 * and signals whether the page has a substantive gloss in the active locale.
 */
export function resolveGlossLayers(opts: {
  glosses: GlossSource[];
  moeEntry: MoeEntry | null;
  hakkaCertEntry: HakkaCertEntry | null;
  locale: Locale;
  preferVerbatimOverUnverified?: boolean;
}): ResolvedGlossLayers {
  const { glosses, moeEntry, hakkaCertEntry, locale, preferVerbatimOverUnverified = false } = opts;
  const hasGradeA = glosses.some((g) => g.grade === "A");
  const hasCoreZh = glosses.some((g) => Boolean(g.zh));
  const hasVerbatim = Boolean(moeEntry || hakkaCertEntry);
  const useVerbatimAsPrimary =
    locale !== "en" && hasVerbatim && (preferVerbatimOverUnverified || !hasCoreZh);

  let primaryGlosses: GlossSource[];
  let secondaryGlosses: GlossSource[];
  if (hasGradeA) {
    primaryGlosses = glosses.filter((g) => g.grade === "A");
    secondaryGlosses = glosses.filter((g) => g.grade !== "A");
  } else if (useVerbatimAsPrimary) {
    primaryGlosses = [];
    secondaryGlosses = glosses;
  } else if (locale !== "en" && hasCoreZh) {
    primaryGlosses = glosses.filter((g) => Boolean(g.zh));
    secondaryGlosses = glosses.filter((g) => !g.zh);
  } else {
    primaryGlosses = glosses;
    secondaryGlosses = [];
  }

  const isEnOnlyView =
    !hasVerbatim &&
    locale !== "en" &&
    primaryGlosses.length > 0 &&
    !primaryGlosses.some((g) => Boolean(g.zh));

  const hasSubstantiveGloss =
    hasVerbatim ||
    (locale === "en"
      ? primaryGlosses.some((g) => Boolean(g.en || g.zh))
      : primaryGlosses.some((g) => Boolean(g.zh)));

  return { primaryGlosses, secondaryGlosses, isEnOnlyView, hasSubstantiveGloss };
}

const HPP_INITIAL_MAP: Array<[string, string]> = [
  ["ng", "ŋ"],
  ["ny", "ȵ"],
  ["zh", "tʃ"],
  ["ch", "tʃʰ"],
  ["sh", "ʃ"],
  ["rh", "ʒ"],
  ["r", "ʒ"],
  ["z", "ts"],
  ["c", "tsʰ"],
  ["s", "s"],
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
];

/**
 * Maps an H++ syllable's onset to the canonical IPA bucket used by `mapGrouping.ts`
 * so polyphonic reading filters (`bod7` vs `fad7`) align with CLDF map buckets (`p` vs `f`).
 */
export function extractHppOnsetToIpaBucket(hpp: string): string | null {
  const clean = stripTone(hpp.trim().toLowerCase()).replace(/[^a-z]/g, "");
  if (!clean) return null;
  for (const [prefix, ipa] of HPP_INITIAL_MAP) {
    if (clean.startsWith(prefix)) return ipa;
  }
  return "∅";
}

function parseMoeReadingItems(pinyin: string): Array<{ tag: string; reading: string }> {
  const re = /([四海大平安南])[\u20de\u20e3]\s*([^\s四海大平安南]+)/g;
  const items: Array<{ tag: string; reading: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(pinyin)) !== null) {
    items.push({ tag: m[1], reading: m[2] });
  }
  return items;
}

function matchesSelectedHpp(candidateHpp: string, selectedHpp: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const cand = norm(candidateHpp);
  const sel = norm(selectedHpp);
  if (!cand || !sel) return false;
  if (cand === sel) return true;
  if (stripTone(cand) === stripTone(sel)) return true;
  const candOnset = extractHppOnsetToIpaBucket(cand);
  const selOnset = extractHppOnsetToIpaBucket(sel);
  return Boolean(candOnset && selOnset && candOnset === selOnset);
}

/**
 * Checks whether a Moedict heteronym matches an active H++ reading filter.
 * Exact/toneless match passes immediately; onset fallback also links cognate
 * readings like `bud7` (Dabu/Zhao'an) with `bod7` (Sixian/Huiyang).
 */
export function matchMoeHeteronym(
  pinyin: string | undefined,
  selectedHpp: string | null | undefined,
): boolean {
  if (!selectedHpp || !pinyin) return true;
  const items = parseMoeReadingItems(pinyin);
  if (items.length === 0) return true;
  const candidates = items.flatMap((it) =>
    formatMoeReading(it.tag, it.reading, "hpp", false)
      .split(/[\/／,，;；\s]+/)
      .filter(Boolean),
  );
  if (candidates.length === 0) return true;
  return candidates.some((c) => matchesSelectedHpp(c, selectedHpp));
}

export function matchHakkaCertGroup(
  rows: Array<{ d: string; py: string }>,
  selectedHpp: string | null | undefined,
): boolean {
  if (!selectedHpp || rows.length === 0) return true;
  const candidates: string[] = [];
  for (const row of rows) {
    const formatted = formatHakkaCertReading(row.d, row.py, "hpp", false);
    for (const tok of formatted.split(/[\/／,，;；()（）【】\s]+/)) {
      if (tok && /^[a-z]+[0-8]*$/i.test(tok)) candidates.push(tok);
    }
  }
  if (candidates.length === 0) return true;
  return candidates.some((c) => matchesSelectedHpp(c, selectedHpp));
}

export interface FoldedVarietySnapshot<R> {
  name: string;
  year: number | null;
  readings: R;
}

export type CollapsedVariety<
  T extends { lidx: number; v: CldfVarietyMeta; readings: Array<{ val: string; ipa: string; display: string }> },
> = T & {
  foldedSnapshots: Array<FoldedVarietySnapshot<T["readings"]>>;
};

const YEAR_SUFFIX_RE = /^(.+?)[（(](\d{4})[）)]$/;

/**
 * Folds diachronic snapshot rows (e.g. `梅縣（1995）`, `梅縣（2020）`) into their
 * base modern variety row (`梅縣`) when the base row exists in the same subgroup.
 */
export function collapseTemporalVarieties<
  T extends { lidx: number; v: CldfVarietyMeta; readings: Array<{ val: string; ipa: string; display: string }> },
>(groups: T[]): Array<CollapsedVariety<T>> {
  const baseByKey = new Map<string, CollapsedVariety<T>>();
  const pending: Array<{ item: CollapsedVariety<T>; baseName: string | null }> = [];

  for (const g of groups) {
    const wrapped: CollapsedVariety<T> = { ...g, foldedSnapshots: [] };
    const m = YEAR_SUFFIX_RE.exec(g.v.name.trim());
    const baseName = m ? m[1].trim() : null;
    pending.push({ item: wrapped, baseName });

    if (!baseName || g.v.tier !== "diachronic") {
      const key = `${g.v.subgroup}\0${g.v.name.trim()}`;
      if (!baseByKey.has(key)) {
        baseByKey.set(key, wrapped);
      }
    }
  }

  const out: Array<CollapsedVariety<T>> = [];
  for (const { item, baseName } of pending) {
    if (baseName) {
      const key = `${item.v.subgroup}\0${baseName}`;
      const base = baseByKey.get(key);
      if (base && base.lidx !== item.lidx && (item.v.tier === "diachronic" || !item.v.isHist)) {
        base.foldedSnapshots.push({
          name: item.v.name,
          year: item.v.year,
          readings: item.readings,
        });
        continue;
      }
    }
    out.push(item);
  }

  for (const item of out) {
    if (item.foldedSnapshots.length > 1) {
      item.foldedSnapshots.sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
    }
  }

  return out;
}

const MACRO_DIALECT_PRIORITY = [
  "huiyang",
  "meixian",
  "hongkong-newterritories",
  "dabu-baihou",
  "changting",
  "xingning",
  "wuhua",
  "shenzhen-baoan",
  "huiyang-danshui",
  "huidong-daling",
  "huiyang-1987",
];

/**
 * Selects up to `maxCount` macro-region dialect hubs for the single-line EntryMasthead
 * quick-glance strip, always preserving `activeDialect` and keeping the original display order.
 */
export function selectMacroDialectChips<T extends { meta: { slug: string } }>(
  chips: T[],
  activeDialect: string,
  maxCount = 5,
): { visible: T[]; total: number; hasMore: boolean } {
  if (chips.length <= maxCount) {
    return { visible: chips, total: chips.length, hasMore: false };
  }
  const bySlug = new Map(chips.map((c) => [c.meta.slug, c]));
  const chosen = new Set<string>();
  if (bySlug.has(activeDialect)) {
    chosen.add(activeDialect);
  }
  for (const slug of MACRO_DIALECT_PRIORITY) {
    if (chosen.size >= maxCount) break;
    if (bySlug.has(slug)) chosen.add(slug);
  }
  for (const c of chips) {
    if (chosen.size >= maxCount) break;
    chosen.add(c.meta.slug);
  }
  const visible = chips.filter((c) => chosen.has(c.meta.slug));
  return { visible, total: chips.length, hasMore: chips.length > visible.length };
}

const HAN_CHAR_RE = /^[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]$/u;

/** Extract only valid CJK Han characters (ignoring punctuation, ellipses, dashes, etc.). */
export function extractHanChars(text: string): string[] {
  return Array.from(text).filter((ch) => HAN_CHAR_RE.test(ch));
}
