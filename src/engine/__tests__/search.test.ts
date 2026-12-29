import { describe, expect, it } from "vitest";
import type { CharRecord, SearchRow } from "../../types";
import { runUnifiedSearch } from "../search";

const SAMPLE_WORDS: SearchRow[] = [
  ["轉屋下", "转屋下", "zon3 vug7 ha1", "zon vug ha", 1 | 8, "A", "回到家中", "to return home; go home", "回家"],
  ["發夢", "发梦", "bod7 mung5", "bod mung", 1 | 2 | 4, "A", "睡覺時做夢", "to dream while sleeping", "做夢"],
  ["發燒", "发烧", "fad7 sau1", "fad sau", 1 | 2, "A", "體溫升高；與「發夢」bod7 分立。", "to have a fever", "發燒"],
  ["手指公", "手指公", "siu3 zi3 gung1", "siu zi gung", 0b111111111, "A", "大拇指", "thumb", "大拇指"],
  ["𠊎兜", "𠊎兜", "ngai2 deu1", "ngai deu", 1 | 64, "A", "我們", "we; us", "我們"],
  ["食飯", "食饭", "sid8 fan5", "sid fan", 1 | 8, "C", "", "to eat a meal", ""],
];

const SAMPLE_CHARS: Record<string, CharRecord> = {
  𠊎: { r: { huiyang: ["ngai2"] }, g: "A", zh: "我", en: "I; me" },
  發: { r: { huiyang: ["fad7", "bod7"] }, s: "发", g: "C", en: "to issue; send" },
  发: { t: "發" },
};

const ST: Record<string, string> = { 发: "發", 转: "轉", 饭: "飯" };

describe("unified omnibox search", () => {
  it("matches exact Traditional and Simplified Hanzi", () => {
    const trad = runUnifiedSearch("發夢", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(trad[0].headword).toBe("發夢");
    const simp = runUnifiedSearch("发梦", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(simp[0].headword).toBe("發夢");
  });

  it("supports Mandarin-to-Hakka reverse lookup", () => {
    const res = runUnifiedSearch("回家", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res[0].headword).toBe("轉屋下");
    expect(res[0].match).toBe("mandarin");
  });

  it("supports English-to-Hakka reverse lookup", () => {
    const res = runUnifiedSearch("thumb", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res[0].headword).toBe("手指公");
    expect(res[0].match).toBe("english");
  });

  it("supports fuzzy pinyin lookup (n->l, -t->-d, f->v)", () => {
    const res = runUnifiedSearch("sit van", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res.some((r) => r.headword === "食飯" && r.match === "fuzzy")).toBe(true);
  });

  it("returns Ext-B char records", () => {
    const res = runUnifiedSearch("𠊎", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res[0].kind).toBe("char");
    expect(res[0].headword).toBe("𠊎");
  });

  it("ignores quoted cross-references in Chinese gloss snippets", () => {
    const res = runUnifiedSearch("發夢", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res.some((r) => r.headword === "發夢")).toBe(true);
    expect(res.some((r) => r.headword === "發燒")).toBe(false);
  });
});
