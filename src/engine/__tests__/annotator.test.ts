import { describe, expect, it } from "vitest";
import type { AnnotatorLexicon } from "../../types";
import { annotateText } from "../annotator";
import { formatHppSyllable } from "../phonology";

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
    const sandhiToks = annotateText("斷掌", mxLex, { sandhi: true });
    expect(sandhiToks.map((t) => t.pron)).toEqual(["ton1*", "zong3"]);
    expect(sandhiToks[0].sandhiToneValue).toBe("45");
    expect(
      formatHppSyllable(
        sandhiToks[0].pron!,
        "ipa_value",
        "meixian",
        false,
        mxLex.toneValues,
        sandhiToks[0].sandhiToneValue,
      ),
    ).toBe("tʰɔn⁴⁵");

    const broken = annotateText("斷，掌", mxLex, { sandhi: true });
    expect(broken.map((t) => t.pron)).toEqual(["ton1", null, "zong3"]);
  });

  it("applies Wuhua progressive assimilation and Changting Shang-tone sandhi", () => {
    const whLex: AnnotatorLexicon = {
      dialect: "wuhua",
      name: "五華",
      toneValues: { "1": "55", "2": "35", "3": "31", "5": "51", "7": "1", "8": "5" },
      chars: { 白: ["pag8"], 雪: ["sied7"], 哩: ["li3"] },
      charTags: {},
      words: {},
      weights: {},
      simpTrad: {},
    };
    expect(annotateText("白雪雪哩", whLex, { sandhi: true }).map((t) => t.pron)).toEqual([
      "pag8",
      "sied7",
      "sied7",
      "di1",
    ]);

    const ctLex: AnnotatorLexicon = {
      dialect: "changting",
      name: "長汀",
      toneValues: { "1": "33", "2": "24", "3": "42", "5": "54", "6": "21" },
      chars: { 好: ["hau3"], 使: ["shii3"] },
      charTags: {},
      words: { 好使: ["hau3 shii3"] },
      weights: { 好使: 200 },
      simpTrad: {},
    };
    expect(annotateText("好使", ctLex, { sandhi: true }).map((t) => t.pron)).toEqual([
      "hau2",
      "shii3",
    ]);
  });
});
