import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatHistCitationTag,
  HIST_LEX_SOURCE_META,
} from "../../components/HistLexVerbatimSection";
import { loadHistLexEntry, resetDataLoaderCache } from "../dataLoader";
import { padBucket, wordBucketIndex } from "../hash";
import { formatHistLexReading } from "../phonology";

describe("HistLex citation formatting, reading conversion, and loader", () => {
  beforeEach(() => {
    resetDataLoaderCache();
    vi.restoreAllMocks();
  });

  it("maps Rey 1926 citation tags cleanly across locales", () => {
    expect(formatHistCitationTag("V. S.", "zh-Hant")).toBe("聖人言行");
    expect(formatHistCitationTag("V.S.", "zh-Hans")).toBe("圣人言行");
    expect(formatHistCitationTag("Pr.", "en")).toBe("Livre de prières");
    expect(formatHistCitationTag("UnknownTag", "zh-Hant")).toBe("UnknownTag");
  });

  it("does not mention OCR draft in Rey 1926 source metadata", () => {
    const meta = HIST_LEX_SOURCE_META.rey1926;
    expect(meta.licenseZhHant).not.toMatch(/ocr/i);
    expect(meta.licenseZhHans).not.toMatch(/ocr/i);
    expect(meta.licenseEn).not.toMatch(/ocr/i);
    expect(meta.titleZhHant).not.toMatch(/ocr/i);
    expect(meta.titleZhHans).not.toMatch(/ocr/i);
    expect(meta.titleEn).not.toMatch(/ocr/i);
  });

  it("formats historical H++ readings across notations and nlFuzzy", () => {
    expect(formatHistLexReading("bod7 mung5 / fad7 mung5", "hpp")).toBe("bod7 mung5 / fad7 mung5");
    expect(formatHistLexReading("bod7 mung5 / fad7 mung5", "hpp_diacritic")).toBe("bodˋ mung^ / fadˋ mung^");
    expect(formatHistLexReading("bod7 mung5 / fad7 mung5", "ipa_value")).toBe("pɔt¹ muŋ⁵² / fat¹ muŋ⁵²");
    expect(formatHistLexReading("bod7 mung5 / fad7 mung5", "hkilang")).toBe("bŏt mùng / făt mùng");
    expect(formatHistLexReading("bod7 mung5 / fad7 mung5", "hkilang_numeric")).toBe("bot5 mung4 / fat5 mung4");
    expect(formatHistLexReading("ngin2 ngai2", "hpp", true)).toBe("ngin2 ngai2");
    expect(formatHistLexReading("na1 li2", "hpp", true)).toBe("la1 li2");
  });

  it("preserves palatalized zh/ch/sh distinctions in historical IPA and HKILANG", () => {
    expect(formatHistLexReading("id7 zhong1 den5", "ipa_value")).toBe("it¹ tʃɔŋ⁴⁴ ten⁵²");
    expect(formatHistLexReading("id7 zhong1 den5", "hkilang")).toBe("yĭt zhóng dèn");
  });

  it("loads hist_lex shards by FNV-1a bucket and handles missing shards gracefully", async () => {
    const sample = {
      title: "一張凳",
      sources: [
        {
          src: "rey1926",
          senses: [{ r: "yt tchōng tén", g: "un banc.", l: "fr", p: 890 }],
        },
      ],
    };
    const b = padBucket(wordBucketIndex("一張凳"));
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/data/hist_lex/x${b}.json`)) {
        return new Response(JSON.stringify({ 一張凳: sample }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const hit = await loadHistLexEntry("一張凳");
    expect(hit?.title).toBe("一張凳");
    expect(hit?.sources[0].src).toBe("rey1926");
    expect(fetchMock).toHaveBeenCalled();

    const miss = await loadHistLexEntry("絕對不存在嘅詞");
    expect(miss).toBeNull();
  });
});
