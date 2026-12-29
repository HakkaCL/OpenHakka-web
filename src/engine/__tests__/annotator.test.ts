import { describe, expect, it } from "vitest";
import type { AnnotatorLexicon } from "../../types";
import { annotateText } from "../annotator";

const MOCK_LEX: AnnotatorLexicon = {
  dialect: "huiyang",
  name: "標準惠陽",
  toneValues: { "1": "44", "2": "11", "3": "31", "5": "53", "7": "1", "8": "5" },
  chars: {
    𠊎: ["ngai2"],
    係: ["he5"],
    發: ["fad7", "bod7"],
    夢: ["mung5"],
    燒: ["sau1"],
    你: ["ni3"],
    腦: ["nau3"],
  },
  charTags: { 𠊎: "v" },
  words: {
    發夢: ["bod7 mung5"],
    發燒: ["fad7 sau1"],
  },
  weights: {
    發夢: 400,
    發燒: 450,
  },
  simpTrad: { 发: "發", 梦: "夢", 烧: "燒" },
};

describe("Viterbi DP annotator", () => {
  it("handles Ext-B 𠊎, polyphone words, and simplified bridge", () => {
    const toks = annotateText("𠊎發夢发烧", MOCK_LEX);
    expect(toks.map((t) => t.char)).toEqual(["𠊎", "發", "夢", "发", "烧"]);
    expect(toks.map((t) => t.pron)).toEqual(["ngai2", "bod7", "mung5", "fad7", "sau1"]);
    expect(toks[0].source).toBe("variant");
    expect(toks[1].source).toBe("word");
    expect(toks[1].isPolyphone).toBe(true);
  });

  it("supports nlFuzzy and single-index/global overrides", () => {
    const fuzzy = annotateText("你腦", MOCK_LEX, { nlFuzzy: true });
    expect(fuzzy.map((t) => t.pron)).toEqual(["li3", "lau3"]);

    const custom = annotateText("發夢", MOCK_LEX, { indexOverrides: { 0: "fad7" } });
    expect(custom[0].pron).toBe("fad7");
    expect(custom[0].source).toBe("custom");
  });

  it("applies Meixian tone sandhi when sandhi option is enabled", () => {
    const mxLex: AnnotatorLexicon = {
      dialect: "meixian",
      name: "梅縣",
      toneValues: { "1": "44", "2": "11", "3": "31", "5": "52", "7": "1", "8": "5" },
      chars: { 斷: ["ton1"], 掌: ["zong3"] },
      charTags: {},
      words: { 斷掌: ["ton1 zong3"] },
      weights: { 斷掌: 300 },
      simpTrad: {},
    };
    expect(annotateText("斷掌", mxLex, { sandhi: false }).map((t) => t.pron)).toEqual(["ton1", "zong3"]);
    expect(annotateText("斷掌", mxLex, { sandhi: true }).map((t) => t.pron)).toEqual(["ton1*", "zong3"]);
  });
});
