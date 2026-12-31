import type { Locale, RecommendPool } from "../types";

export interface RecommendationItem {
  kind: "word" | "char" | "query";
  value: string;
  label: string;
}

export interface RecommendationDraw {
  words: string[];
  chars: string[];
  mandarin: [string, string];
  english: string;
  pinyin: string;
}

export interface DrawOptions {
  wordCount?: number;
  charCount?: number;
  rng?: () => number;
  storage?: Storage | null;
  commit?: boolean;
}

interface SeenState {
  w: string[];
  c: string[];
  m: string[];
  e: string[];
  p: string[];
}

const STORAGE_KEY = "openhakka:rec-seen:v1";
const WINDOW_CAPS: Record<keyof SeenState, number> = {
  w: 48,
  c: 32,
  m: 16,
  e: 16,
  p: 16,
};

export const FALLBACK_RECOMMEND_POOL: RecommendPool = {
  words: [
    "落水",
    "月光",
    "手指公",
    "下晝",
    "上晝",
    "發夢",
    "唔使",
    "今下",
    "日頭",
    "食晝",
    "轉屋下",
    "人客",
    "後生",
    "斷暗",
    "水鞋",
    "老妹",
  ],
  chars: ["𠊎", "佢", "係", "細", "行", "食", "轉", "月", "日", "水", "妹", "牛"],
  mandarin: [
    ["下雨", "下雨"],
    ["大拇指", "大拇指"],
    ["下午", "下午"],
    ["月亮", "月亮"],
    ["鼻子", "鼻子"],
    ["年輕", "年轻"],
  ],
  english: ["rain", "thumb", "moon", "afternoon", "dream", "nose"],
  pinyin: ["ngai2", "log8 sui3", "ngied8 gong1", "ha1 ziu5", "bod7 mung5", "heu5 sang1"],
};

function defaultRng(): number {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] / 0x100000000;
  }
  return Math.random();
}

function getDefaultStorage(): Storage | null {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

function readSeenState(storage: Storage | null): SeenState {
  const empty: SeenState = { w: [], c: [], m: [], e: [], p: [] };
  if (!storage) return empty;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<SeenState>;
    return {
      w: Array.isArray(parsed.w) ? parsed.w.filter((x): x is string => typeof x === "string") : [],
      c: Array.isArray(parsed.c) ? parsed.c.filter((x): x is string => typeof x === "string") : [],
      m: Array.isArray(parsed.m) ? parsed.m.filter((x): x is string => typeof x === "string") : [],
      e: Array.isArray(parsed.e) ? parsed.e.filter((x): x is string => typeof x === "string") : [],
      p: Array.isArray(parsed.p) ? parsed.p.filter((x): x is string => typeof x === "string") : [],
    };
  } catch {
    return empty;
  }
}

function writeSeenState(storage: Storage | null, state: SeenState): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

function updateRecent(recent: string[], picked: string[], cap: number): string[] {
  const pickedSet = new Set(picked);
  const kept = recent.filter((item) => !pickedSet.has(item));
  const merged = kept.concat(picked);
  return merged.length > cap ? merged.slice(merged.length - cap) : merged;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function pickFromPool<T>(
  items: T[],
  recentKeys: string[],
  count: number,
  rng: () => number,
  keyOf: (item: T) => string,
  filterFn?: (item: T, picked: T[]) => boolean,
): T[] {
  if (count <= 0 || items.length === 0) return [];

  // Dedupe pool by key while preserving first occurrence
  const deduped: T[] = [];
  const seenKeyInPool = new Set<string>();
  for (const item of items) {
    const k = keyOf(item);
    if (seenKeyInPool.has(k)) continue;
    seenKeyInPool.add(k);
    deduped.push(item);
  }

  const recentIdx = new Map<string, number>();
  recentKeys.forEach((k, idx) => recentIdx.set(k, idx));

  const unseen: T[] = [];
  const seen: T[] = [];
  for (const item of deduped) {
    if (recentIdx.has(keyOf(item))) seen.push(item);
    else unseen.push(item);
  }

  const shuffledUnseen = shuffle(unseen, rng);
  // Oldest seen first so recycled entries maximize time since last appearance
  seen.sort((a, b) => (recentIdx.get(keyOf(a)) ?? 0) - (recentIdx.get(keyOf(b)) ?? 0));

  const picked: T[] = [];
  const pickedKeys = new Set<string>();

  const tryTake = (source: T[], applyFilter: boolean) => {
    for (const item of source) {
      if (picked.length >= count) break;
      const k = keyOf(item);
      if (pickedKeys.has(k)) continue;
      if (applyFilter && filterFn && !filterFn(item, picked)) continue;
      picked.push(item);
      pickedKeys.add(k);
    }
  };

  tryTake(shuffledUnseen, true);
  tryTake(seen, true);
  if (picked.length < count && filterFn) {
    tryTake(shuffledUnseen, false);
    tryTake(seen, false);
  }

  return picked;
}

function resolvePool(pool?: RecommendPool): RecommendPool {
  return {
    words: pool?.words?.length ? pool.words : FALLBACK_RECOMMEND_POOL.words,
    chars: pool?.chars?.length ? pool.chars : FALLBACK_RECOMMEND_POOL.chars,
    mandarin: pool?.mandarin?.length ? pool.mandarin : FALLBACK_RECOMMEND_POOL.mandarin,
    english: pool?.english?.length ? pool.english : FALLBACK_RECOMMEND_POOL.english,
    pinyin: pool?.pinyin?.length ? pool.pinyin : FALLBACK_RECOMMEND_POOL.pinyin,
  };
}

export function recordRecommendationBatch(
  draw: RecommendationDraw,
  storage?: Storage | null,
): void {
  const target = storage !== undefined ? storage : getDefaultStorage();
  if (!target) return;
  const seen = readSeenState(target);
  writeSeenState(target, {
    w: updateRecent(seen.w, draw.words, WINDOW_CAPS.w),
    c: updateRecent(seen.c, draw.chars, WINDOW_CAPS.c),
    m: updateRecent(seen.m, [draw.mandarin[0]], WINDOW_CAPS.m),
    e: updateRecent(seen.e, [draw.english], WINDOW_CAPS.e),
    p: updateRecent(seen.p, [draw.pinyin], WINDOW_CAPS.p),
  });
}

export function drawRecommendationBatch(
  pool?: RecommendPool,
  options: DrawOptions = {},
): RecommendationDraw {
  const wordCount = options.wordCount ?? 4;
  const charCount = options.charCount ?? 2;
  const rng = options.rng ?? defaultRng;
  const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
  const commit = options.commit ?? true;

  const resolved = resolvePool(pool);
  const seen = readSeenState(storage);

  const words = pickFromPool(
    resolved.words,
    seen.w,
    wordCount,
    rng,
    (w) => w,
    (candidate, picked) => {
      const lead = Array.from(candidate)[0];
      return !picked.some((w) => Array.from(w)[0] === lead);
    },
  );

  const wordCharSet = new Set<string>();
  for (const w of words) {
    for (const ch of Array.from(w)) {
      wordCharSet.add(ch);
    }
  }

  const chars = pickFromPool(
    resolved.chars,
    seen.c,
    charCount,
    rng,
    (c) => c,
    (candidate) => !wordCharSet.has(candidate),
  );

  const mandarin =
    pickFromPool(resolved.mandarin, seen.m, 1, rng, (pair) => pair[0])[0] ??
    FALLBACK_RECOMMEND_POOL.mandarin[0];
  const english =
    pickFromPool(resolved.english, seen.e, 1, rng, (e) => e)[0] ??
    FALLBACK_RECOMMEND_POOL.english[0];
  const pinyin =
    pickFromPool(resolved.pinyin, seen.p, 1, rng, (p) => p)[0] ??
    FALLBACK_RECOMMEND_POOL.pinyin[0];

  const draw = { words, chars, mandarin, english, pinyin };
  if (commit) {
    recordRecommendationBatch(draw, storage);
  }
  return draw;
}

export function formatRecommendationItems(
  draw: RecommendationDraw,
  locale: Locale,
): RecommendationItem[] {
  const items: RecommendationItem[] = [];
  for (const w of draw.words) {
    items.push({ kind: "word", value: w, label: w });
  }
  for (const ch of draw.chars) {
    items.push({ kind: "char", value: ch, label: ch });
  }
  const reverseValue =
    locale === "en"
      ? draw.english
      : locale === "zh-Hans"
        ? draw.mandarin[1]
        : draw.mandarin[0];
  items.push({ kind: "query", value: reverseValue, label: reverseValue });
  items.push({ kind: "query", value: draw.pinyin, label: draw.pinyin });
  return items;
}
