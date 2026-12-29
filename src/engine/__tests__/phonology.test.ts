import { describe, expect, it } from "vitest";
import {
  applyNlFuzzy,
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
    expect(formatMoeReading("海", "bod⁵mung³³", "hpp")).toBe("bod7 mung6");
    expect(formatMoeReading("大", "bud²¹mung⁵³", "ipa_value")).toBe("put²¹ muŋ⁵³");
    expect(formatMoeReading("大", "rhang¹¹³", "ipa_chao")).toBe("ʒaŋ˩˩˧");
    expect(formatMoeReading("四", "bod²mung⁵⁵", "toneless")).toBe("bod mung");
  });

  it("handles extended H++ vowels, syllabic v, postalveolar ii, and -nnh", () => {
    expect(formatHppSyllable("baen1", "ipa", "huiyang")).toBe("pæn1");
    expect(formatHppSyllable("baen1", "ipa_value", "huiyang")).toBe("pæn⁴⁴");
    expect(formatHppSyllable("loe2", "ipa", "huiyang")).toBe("lœ2");
    expect(formatHppSyllable("jy1", "ipa", "huiyang")).toBe("tɕy1");
    expect(formatHppSyllable("jy1", "hpp_diacritic", "huiyang")).toBe("jȳ");
    expect(formatHppSyllable("v3", "ipa", "huiyang")).toBe("v̩3");
    expect(formatHppSyllable("zhii1", "ipa", "huiyang")).toBe("tʃʅ1");
    expect(formatHppSyllable("hiunnh7", "ipa", "huiyang")).toBe("hiu\u0303ʔ7");
  });
});
