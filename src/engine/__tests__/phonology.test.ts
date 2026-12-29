import { describe, expect, it } from "vitest";
import {
  applyNlFuzzy,
  describeReadingTones,
  formatCldfReading,
  formatHppSequence,
  formatHppSyllable,
  formatMoeReading,
  fuzzyPinyinKey,
  stripTone,
} from "../phonology";

describe("phonology engine", () => {
  it("strips tones and sandhi suffixes cleanly", () => {
    expect(stripTone("ngid7")).toBe("ngid");
    expect(stripTone("tien1*")).toBe("tien");
    expect(stripTone("liu01")).toBe("liu");
  });

  it("applies one-way n->l fuzzy merger without touching ng-", () => {
    expect(applyNlFuzzy("ni3")).toBe("li3");
    expect(applyNlFuzzy("nau3")).toBe("lau3");
    expect(applyNlFuzzy("ngai2")).toBe("ngai2");
    expect(applyNlFuzzy("ngin2")).toBe("ngin2");
    expect(applyNlFuzzy("n2")).toBe("n2");
  });

  it("formats H++ to broad IPA, narrow IPA, values, Chao, and HKILANG", () => {
    expect(formatHppSyllable("ngid7", "toneless", "huiyang")).toBe("ngid");
    expect(formatHppSyllable("ngid7", "ipa_narrow", "huiyang")).toBe("ȵit\u031a¹");
    expect(formatHppSyllable("ngag7", "ipa_narrow", "huiyang")).toBe("ŋak\u031a¹");
    expect(formatHppSyllable("gien5", "ipa_narrow", "huiyang")).toBe("cien⁵³");
    expect(formatHppSyllable("tien1", "ipa_value", "huiyang")).toContain("⁴⁴");
    expect(formatHppSyllable("tien1", "ipa_chao", "huiyang")).toContain("˦˦");
    expect(formatHppSequence("ngai2 he5", "hpp", "huiyang", { nlFuzzy: true })).toBe("ngai2 he5");
    expect(formatHppSequence("ni3 nau3", "hpp", "huiyang", { nlFuzzy: true })).toBe("li3 lau3");
  });

  it("produces canonical fuzzy pinyin keys for reverse lookup", () => {
    expect(fuzzyPinyinKey("nit")).toBe(fuzzyPinyinKey("lid"));
    expect(fuzzyPinyinKey("ngit")).toBe(fuzzyPinyinKey("ngid"));
    expect(fuzzyPinyinKey("fan")).toBe(fuzzyPinyinKey("van"));
    expect(fuzzyPinyinKey("zho")).toBe(fuzzyPinyinKey("zo"));
  });

  it("converts Taiwan 6-dialect verbatim readings across notations", () => {
    expect(formatMoeReading("四", "bod²mung⁵⁵", "hpp")).toBe("bod7 mung5");
    expect(formatMoeReading("四", "bod²mung⁵⁵", "hpp_diacritic")).toBe("bodˋ mung");
    expect(formatMoeReading("海", "bod⁵mung³³", "hpp")).toBe("bod7 mung6");
    expect(formatMoeReading("海", "bod⁵mung³³", "hpp_diacritic")).toBe("bod mung+");
    expect(formatMoeReading("大", "bud²¹mung⁵³", "ipa_value")).toBe("put²¹ muŋ⁵³");
    expect(formatMoeReading("大", "rhang¹¹³", "ipa_chao")).toBe("ʒaŋ˩˩˧");
    expect(formatMoeReading("大", "liu³⁵", "hpp")).toBe("liu01");
    expect(formatMoeReading("大", "liu³⁵", "hpp_diacritic")).toBe("liuˊ");
    expect(formatMoeReading("四", "bod²mung⁵⁵", "toneless")).toBe("bod mung");
  });

  it("handles extended H++ vowels, syllabic v, postalveolar ii, -nnh, and official diacritics", () => {
    expect(formatHppSyllable("baen1", "ipa", "huiyang")).toBe("pæn1");
    expect(formatHppSyllable("baen1", "ipa_value", "huiyang")).toBe("pæn⁴⁴");
    expect(formatHppSyllable("loe2", "ipa", "huiyang")).toBe("lœ2");
    expect(formatHppSyllable("jy1", "ipa", "huiyang")).toBe("tɕy1");
    expect(formatHppSyllable("ngai2", "hpp_diacritic", "huiyang")).toBe("ngaiˇ");
    expect(formatHppSyllable("he5", "hpp_diacritic", "huiyang")).toBe("he^");
    expect(formatHppSyllable("ga1", "hpp_diacritic", "tw-sixian")).toBe("gaˊ");
    expect(formatHppSyllable("hag7", "hpp_diacritic", "tw-sixian")).toBe("hagˋ");
    expect(formatHppSyllable("v3", "ipa", "huiyang")).toBe("v̩3");
    expect(formatHppSyllable("zhii1", "ipa", "huiyang")).toBe("tʃʅ1");
    expect(formatHppSyllable("hiunnh7", "ipa", "huiyang")).toBe("hiu\u0303ʔ7");
  });

  it("applies dialect-aware @hakkacl/hakka conversions and graceful fallback", () => {
    expect(formatHppSyllable("ziim1", "ipa", "meixian")).toBe("tsəm1");
    expect(formatHppSyllable("ziim1", "gd", "meixian")).toBe("zem1");
    expect(formatHppSyllable("leu2", "ipa", "changting")).toBe("ləɯ2");
    expect(formatHppSyllable("zhii1", "ipa", "xingning")).toBe("tʂʅ1");
    expect(formatHppSyllable("id7", "hkilang", "hongkong-newterritories")).toBe("yit5");
    expect(formatHppSyllable("???", "ipa", "huiyang")).toBe("???");
    expect(formatHppSequence("tian1 tan2", "ipa_value", "meixian", { sandhi: true })).toBe(
      "tʰian⁴⁵ tʰan¹¹",
    );
    expect(formatHppSequence("tian1 tan2", "hpp", "meixian", { sandhi: true })).toBe(
      "tian1* tan2",
    );
  });

  it("memoizes formatHppSequence and fast-paths plain H++", () => {
    const toneValues = { "1": "44", "2": "11" };
    expect(formatHppSequence("  ngai2   he5  ", "hpp", "huiyang")).toBe("ngai2   he5");
    const first = formatHppSequence("ngid7 ngag7", "ipa_narrow", "huiyang", { toneValues });
    const second = formatHppSequence("ngid7 ngag7", "ipa_narrow", "huiyang", { toneValues });
    expect(second).toBe(first);
  });

  it("describes actual reading tone classes and pitch values per dialect", () => {
    const mxTones = { "1": "44", "2": "11", "3": "31", "5": "52", "7": "1", "8": "5" };
    const ctTones = { "1": "33", "2": "24", "3": "42", "5": "54", "6": "21" };
    expect(describeReadingTones(["bod7", "fad7"], mxTones, "zh-Hant")).toBe("陰入 [1]");
    expect(describeReadingTones(["bue2", "fa2", "fai2"], ctTones, "zh-Hant")).toBe("陽平 [24]");
    expect(describeReadingTones(["hang2", "hen5", "hong2"], mxTones, "zh-Hant")).toBe(
      "陽平 [11] · 去聲 [52]",
    );
    expect(describeReadingTones(["ie5", "ie6"], ctTones, "zh-Hant")).toBe("陰去 [54] · 陽去 [21]");
    expect(describeReadingTones(["ie5", "ie6"], ctTones, "en")).toBe("Yin Qu [54] · Yang Qu [21]");
  });

  it("formats CLDF IPA readings across notations, variants, nlFuzzy, and fallback", () => {
    const huiyang = { id: "huiyang", name: "惠陽（標準）" };
    expect(formatCldfReading("fat7", "fat", huiyang, "hpp")).toBe("fad7");
    expect(formatCldfReading("fat7", "fat", huiyang, "hpp_diacritic")).toBe("fadˋ");
    expect(formatCldfReading("fat7", "fat", huiyang, "ipa_value")).toBe("fat¹");
    expect(formatCldfReading("fat7", "fat", huiyang, "ipa_chao")).toBe("fat˩");
    expect(formatCldfReading("fat7", "fat", huiyang, "toneless")).toBe("fad");

    const meixian1995 = { id: "meixian-1995", name: "梅縣1995" };
    expect(formatCldfReading("pɔt7", "pɔt", meixian1995, "hpp")).toBe("bod7");
    expect(formatCldfReading("pɔt7", "pɔt", meixian1995, "ipa_value")).toBe("pɔt¹");

    const meixian = { id: "meixian", name: "梅縣" };
    expect(formatCldfReading("sət8", "sət", meixian, "hpp")).toBe("siid8");
    expect(formatCldfReading("sət8", "sət", meixian, "ipa_value")).toBe("sət⁵");
    expect(formatCldfReading("sət8", "sət", meixian, "gd")).toBe("sed6");

    const changting = { id: "changting", name: "長汀" };
    expect(formatCldfReading("pue2", "pue", changting, "hpp")).toBe("bue2");
    expect(formatCldfReading("pue2", "pue", changting, "ipa_value")).toBe("pue²⁴");

    const lianjiang = { id: "mcp_182", name: "連江小滄" };
    expect(formatCldfReading("pɔʔ7", "pɔʔ", lianjiang, "hpp")).toBe("boh7");
    expect(formatCldfReading("pɔʔ7", "pɔʔ", lianjiang, "ipa_value")).toBe("pɔʔ⁵");

    const longchuan = { id: "mcp_210", name: "龍川佗城" };
    expect(formatCldfReading("fat7", "fat", longchuan, "hpp")).toBe("fad7");
    expect(formatCldfReading("fat7", "fat", longchuan, "ipa_value")).toBe("fat¹³");

    const xingning = { id: "xingning", name: "興寧" };
    expect(formatCldfReading("niet8", "niet", xingning, "hpp", true)).toBe("lied8");
    expect(formatCldfReading("niet8", "niet", xingning, "ipa", true)).toBe("liet8");

    expect(formatCldfReading("fɑ7", "fɑ", { id: "mcp_185", name: "金華珊瑚" }, "ipa", false)).toBe(
      "fɑ7",
    );
    expect(formatCldfReading("???", "", huiyang, "hpp")).toBe("???");
  });
});
