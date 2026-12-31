import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatHistCitationTag,
  HIST_LEX_SOURCE_META,
  rankHistLexSources,
  scoreHistLexSource,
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

  it("preserves gZh and dmg metadata on senses, examples, and literary citations", async () => {
    const sample = {
      title: "塞",
      sources: [
        {
          src: "rey1926",
          senses: [
            {
              r: "Sêt",
              hpp: "sed7",
              g: "Combler un fossé.",
              gZh: "填平溝壑。",
              l: "fr",
              p: 827,
              ex: [
                {
                  h: "塞溇一偶窮",
                  r: "sêt māu ut",
                  hpp: "sed7 mau1 ud7",
                  g: "bé: loúng com",
                  gZh: "（原文殘缺，無法辨識。）",
                  dmg: true,
                },
              ],
              litEx: [
                {
                  h: "阻塞主寵降臨其心",
                  r: "tzè sêt",
                  hpp: "zii3 sed7",
                  g: "il empêche la grâce de Dieu. (I. J.)",
                  gZh: "他阻礙天主的聖寵。",
                  c: ["I. J."],
                },
              ],
            },
          ],
        },
      ],
    };
    const b = padBucket(wordBucketIndex("塞"));
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/data/hist_lex/x${b}.json`)) {
        return new Response(JSON.stringify({ 塞: sample }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const hit = await loadHistLexEntry("塞");
    const sense = hit?.sources[0].senses[0];
    expect(sense?.gZh).toBe("填平溝壑。");
    expect(sense?.dmg).toBeUndefined();
    expect(sense?.ex?.[0].gZh).toBe("（原文殘缺，無法辨識。）");
    expect(sense?.ex?.[0].dmg).toBe(true);
    expect(sense?.litEx?.[0].gZh).toBe("他阻礙天主的聖寵。");
  });

  it("supports multi-source hist_lex entries combining rey1926 (fr) and maciver1926 (en)", async () => {
    const sample = {
      title: "發",
      sources: [
        {
          src: "rey1926",
          senses: [
            { r: "Fât", hpp: "fad7", g: "Produire.", gZh: "產生。", l: "fr", p: 606 },
          ],
        },
        {
          src: "maciver1926",
          senses: [
            {
              r: "Fat",
              hpp: "fad7",
              g: "To issue forth, put forth, to manifest.",
              gZh: "發出，吐出，顯現。",
              l: "en",
              p: 107,
              ex: [
                { h: "發財", r: "fat tshôi", hpp: "fad7 coi2", g: "become rich.", gZh: "致富；發財。" },
              ],
            },
          ],
        },
      ],
    };
    const b = padBucket(wordBucketIndex("發"));
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/data/hist_lex/x${b}.json`)) {
        return new Response(JSON.stringify({ 發: sample }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const hit = await loadHistLexEntry("發");
    expect(hit?.sources).toHaveLength(2);
    expect(hit?.sources[0].src).toBe("rey1926");
    expect(hit?.sources[0].senses[0].l).toBe("fr");
    expect(hit?.sources[1].src).toBe("maciver1926");
    expect(hit?.sources[1].senses[0].l).toBe("en");
    expect(hit?.sources[1].senses[0].gZh).toBe("發出，吐出，顯現。");
    expect(hit?.sources[1].senses[0].ex?.[0].gZh).toBe("致富；發財。");
  });
});

describe("HistLex richness ranking", () => {
  it("prefers source with more colloquial examples and richer glosses", () => {
    const rey = {
      src: "rey1926" as const,
      senses: [
        {
          r: "fât",
          g: "Produire, émettre.",
          gZh: "產生，發出。",
          l: "fr" as const,
          ex: [
            { h: "發芽", r: "fât ngâ", g: "germer.", gZh: "發芽。" },
            { h: "發夢", r: "fât móng", g: "rêver.", gZh: "做夢。" },
            { h: "發熱", r: "fât ngiêt", g: "avoir la fièvre.", gZh: "發燒。" },
            { h: "發怒", r: "fât nóu", g: "se fâcher.", gZh: "發怒。" },
            { h: "發財", r: "fât tshôi", g: "s'enrichir.", gZh: "發財。" },
            { h: "發光", r: "fât kuōng", g: "briller.", gZh: "發光。" },
          ],
        },
        { r: "fât", g: "Envoyer.", gZh: "派遣，送出。", l: "fr" as const },
        { r: "fât", g: "Développer.", gZh: "發展，擴大。", l: "fr" as const },
      ],
    };
    const mac = {
      src: "maciver1926" as const,
      senses: [{ r: "fat", g: "Put forth.", gZh: "發出。", l: "en" as const }],
    };

    expect(scoreHistLexSource(rey)).toBeGreaterThan(scoreHistLexSource(mac));
    expect(rankHistLexSources([mac, rey]).map((s) => s.src)).toEqual(["rey1926", "maciver1926"]);
  });

  it("prefers more senses when example counts tie (matching real 夢)", () => {
    const rey = {
      src: "rey1926" as const,
      senses: [
        {
          r: "móng",
          g: "Rêve, songe.",
          gZh: "夢，夢境。",
          l: "fr" as const,
          ex: Array.from({ length: 6 }, (_, i) => ({
            h: `例${i}`,
            r: "x",
            g: "ex.",
            gZh: "例。",
          })),
        },
      ],
    };
    const mac = {
      src: "maciver1926" as const,
      senses: [
        {
          r: "mung",
          g: "A dream.",
          gZh: "夢。",
          l: "en" as const,
          ex: Array.from({ length: 6 }, (_, i) => ({
            h: `例${i}`,
            r: "x",
            g: "ex.",
            gZh: "例。",
          })),
        },
        { r: "mung", g: "To dream.", gZh: "做夢。", l: "en" as const },
      ],
    };

    expect(scoreHistLexSource(mac)).toBeGreaterThan(scoreHistLexSource(rey));
    expect(rankHistLexSources([rey, mac]).map((s) => s.src)).toEqual(["maciver1926", "rey1926"]);
  });

  it("penalizes damaged entries below intact entries", () => {
    const damaged = {
      src: "rey1926" as const,
      senses: [
        {
          r: "x",
          g: "damaged",
          gZh: "（原文殘缺，無法辨識。）",
          dmg: true,
          l: "fr" as const,
          ex: [{ h: "甲", r: "x", g: "dmg", dmg: true }],
        },
      ],
    };
    const intact = {
      src: "maciver1926" as const,
      senses: [{ r: "x", g: "Clear gloss.", gZh: "清楚釋義。", l: "en" as const }],
    };

    expect(scoreHistLexSource(intact)).toBeGreaterThan(scoreHistLexSource(damaged));
    expect(rankHistLexSources([damaged, intact]).map((s) => s.src)).toEqual(["maciver1926", "rey1926"]);
  });

  it("breaks exact ties cleanly without mutating the input array", () => {
    const rey = {
      src: "rey1926" as const,
      senses: [{ r: "r", g: "Gloss text.", gZh: "釋義文字。", l: "fr" as const }],
    };
    const mac = {
      src: "maciver1926" as const,
      senses: [{ r: "r", g: "Gloss text.", gZh: "釋義文字。", l: "en" as const }],
    };
    const input = [rey, mac];

    expect(rankHistLexSources(input, "zh-Hant").map((s) => s.src)).toEqual(["rey1926", "maciver1926"]);
    expect(rankHistLexSources(input, "en").map((s) => s.src)).toEqual(["maciver1926", "rey1926"]);
    expect(input.map((s) => s.src)).toEqual(["rey1926", "maciver1926"]);
  });
});
