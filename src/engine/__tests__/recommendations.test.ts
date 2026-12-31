import { describe, expect, it } from "vitest";
import type { RecommendPool } from "../../types";
import {
  drawRecommendationBatch,
  FALLBACK_RECOMMEND_POOL,
  formatRecommendationItems,
  recordRecommendationBatch,
} from "../recommendations";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe("recommendations", () => {
  it("formats 4 words, 2 chars, 1 locale-matched reverse query, and 1 pinyin query", () => {
    const draw = {
      words: ["落水", "月光", "手指公", "下晝"],
      chars: ["𠊎", "佢"],
      mandarin: ["年輕", "年轻"] as [string, string],
      english: "rain",
      pinyin: "ngai2",
    };

    const hant = formatRecommendationItems(draw, "zh-Hant");
    expect(hant).toHaveLength(8);
    expect(hant.slice(0, 4).map((i) => i.kind)).toEqual(["word", "word", "word", "word"]);
    expect(hant.slice(4, 6).map((i) => i.kind)).toEqual(["char", "char"]);
    expect(hant[6]).toEqual({ kind: "query", value: "年輕", label: "年輕" });
    expect(hant[7]).toEqual({ kind: "query", value: "ngai2", label: "ngai2" });

    const hans = formatRecommendationItems(draw, "zh-Hans");
    expect(hans[6]).toEqual({ kind: "query", value: "年轻", label: "年轻" });

    const en = formatRecommendationItems(draw, "en");
    expect(en[6]).toEqual({ kind: "query", value: "rain", label: "rain" });
  });

  it("does not repeat words or chars across consecutive draws while unseen entries remain and recycles cleanly", () => {
    const pool: RecommendPool = {
      words: ["落水", "月光", "手指公", "下晝", "發夢", "唔使", "今下", "日頭"],
      chars: ["𠊎", "佢", "係", "細"],
      mandarin: [
        ["下雨", "下雨"],
        ["月亮", "月亮"],
      ],
      english: ["rain", "moon"],
      pinyin: ["ngai2", "ha1 ziu5"],
    };
    const storage = createMemoryStorage();
    const rng = makeSeededRng(42);

    const draw1 = drawRecommendationBatch(pool, { storage, rng });
    const draw2 = drawRecommendationBatch(pool, { storage, rng });

    expect(draw1.words).toHaveLength(4);
    expect(draw2.words).toHaveLength(4);
    expect(draw2.words.filter((w) => draw1.words.includes(w))).toEqual([]);

    expect(draw1.chars).toHaveLength(2);
    expect(draw2.chars).toHaveLength(2);
    expect(draw2.chars.filter((c) => draw1.chars.includes(c))).toEqual([]);

    expect(draw2.mandarin[0]).not.toBe(draw1.mandarin[0]);
    expect(draw2.english).not.toBe(draw1.english);
    expect(draw2.pinyin).not.toBe(draw1.pinyin);

    // Third draw exhausts the pool and recycles cleanly (oldest first)
    const draw3 = drawRecommendationBatch(pool, { storage, rng });
    expect(draw3.words).toHaveLength(4);
    expect(new Set(draw3.words).size).toBe(4);
    expect(draw3.chars).toHaveLength(2);
    expect(new Set(draw3.chars).size).toBe(2);
  });

  it("enforces intra-batch diversity on leading characters and word/char overlap", () => {
    const pool: RecommendPool = {
      words: ["食晝", "食夜", "食飯", "發夢", "月光", "下晝"],
      chars: ["食", "月", "晝", "𠊎", "佢"],
      mandarin: [["吃飯", "吃饭"]],
      english: ["dream"],
      pinyin: ["ngai2"],
    };
    const storage = createMemoryStorage();
    const draw = drawRecommendationBatch(pool, { storage, rng: makeSeededRng(7) });

    const leads = draw.words.map((w) => Array.from(w)[0]);
    expect(new Set(leads).size).toBe(draw.words.length);

    const wordChars = new Set(draw.words.flatMap((w) => Array.from(w)));
    for (const ch of draw.chars) {
      expect(wordChars.has(ch)).toBe(false);
    }
  });

  it("falls back cleanly when pool is undefined or empty", () => {
    const storage = createMemoryStorage();
    const fromUndefined = drawRecommendationBatch(undefined, { storage, rng: makeSeededRng(1) });
    expect(fromUndefined.words).toHaveLength(4);
    expect(fromUndefined.chars).toHaveLength(2);
    for (const w of fromUndefined.words) {
      expect(FALLBACK_RECOMMEND_POOL.words).toContain(w);
    }

    const fromEmpty = drawRecommendationBatch(
      { words: [], chars: [], mandarin: [], english: [], pinyin: [] },
      { storage, rng: makeSeededRng(2) },
    );
    expect(fromEmpty.words).toHaveLength(4);
    expect(fromEmpty.chars).toHaveLength(2);
  });

  it("supports pure draw with commit: false followed by explicit recordRecommendationBatch", () => {
    const storage = createMemoryStorage();
    const draw = drawRecommendationBatch(undefined, {
      storage,
      rng: makeSeededRng(99),
      commit: false,
    });
    expect(storage.length).toBe(0);
    recordRecommendationBatch(draw, storage);
    expect(storage.length).toBe(1);
    const next = drawRecommendationBatch(undefined, { storage, rng: makeSeededRng(100) });
    expect(next.words.filter((w) => draw.words.includes(w))).toEqual([]);
  });
});
