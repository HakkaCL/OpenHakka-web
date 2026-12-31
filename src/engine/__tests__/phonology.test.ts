import { describe, expect, it } from "vitest";
import {
  applyNlFuzzy,
  describeReadingTones,
  formatCldfReading,
  formatFormTone,
  formatHakkaCertReading,
  formatHppSequence,
  formatHppSyllable,
  formatMoeReading,
  splitMoeReadingMarkers,
  fuzzyPinyinKey,
  getNotationFamily,
  NOTATION_FAMILIES,
  NOTATION_LABELS,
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

  it("converts 115年度 Hakka Cert 5-dialect readings to H++ and all target notations", () => {
    // 四縣 (incl. 南四縣 inside 【...】)
    expect(formatHakkaCertReading("四縣", "fadˋ seuˊ", "hpp")).toBe("fad7 seu1");
    expect(formatHakkaCertReading("四縣", "iˊ ien【iˊ ian】", "hpp")).toBe("i1 ien5【i1 ian5】");

    // 海陸
    expect(formatHakkaCertReading("海陸", "fad shauˋ (zog shauˋ)", "hpp")).toBe(
      "fad7 shau1 (zog7 shau1)",
    );
    expect(formatHakkaCertReading("海陸", "li+ rhung+", "hpp")).toBe("li6 rhung6");

    // 大埔 (incl. 超陰平 01)
    expect(formatHakkaCertReading("大埔", "fo^ chogˋ (fad^ kien^)", "hpp")).toBe(
      "fo3 chog8 (fad7 kien3)",
    );
    expect(formatHakkaCertReading("大埔", "pon+", "hpp")).toBe("pon1");
    expect(formatHakkaCertReading("大埔", "nenˊ", "hpp")).toBe("nen01");

    // 饒平 (新竹 outside + 卓蘭 inside 【...】)
    expect(formatHakkaCertReading("饒平", "ng ngiugˋ【ngˋ ngiugˋ】", "hpp")).toBe(
      "ng2 ngiug7【ng2 ngiug7】",
    );
    expect(formatHakkaCertReading("饒平", "ng ngiugˋ【ngˋ ngiugˋ】", "ipa_value")).toBe(
      "ŋ̍⁵⁵ ŋiuk²【ŋ̍⁵³ ŋiuk²】",
    );
    expect(formatHakkaCertReading("饒平", "ng ngiugˋ【ngˋ ngiugˋ】", "hpp_diacritic")).toBe(
      "ng ngiugˋ【ngˋ ngiugˋ】",
    );
    expect(formatHakkaCertReading("饒平", "liˊ rhiungˊ【li rhiung/li iung】", "hpp")).toBe(
      "li5 rhiung5【li5 rhiung5/li5 iung5】",
    );
    expect(formatHakkaCertReading("饒平", "liˊ rhiungˊ【li rhiung/li iung】", "ipa_value")).toBe(
      "li²⁴ ʒiuŋ²⁴【li⁵⁵ ʒiuŋ⁵⁵/li⁵⁵ iuŋ⁵⁵】",
    );
    expect(formatHakkaCertReading("饒平", "bodˋ adˋ【fadˋ kien^/bodˋ adˋ】", "hpp")).toBe(
      "bod7 ad7【fad7 kien3/bod7 ad7】",
    );

    // 詔安 (incl. U+02C6 modifier circumflex)
    expect(formatHakkaCertReading("詔安", "shiedˋ funˇ", "hpp")).toBe("shied8 fun1");
    expect(formatHakkaCertReading("詔安", "piang zu^/zi^/zii^", "hpp")).toBe("piang5 zu3/zi3/zii3");
    expect(formatHakkaCertReading("詔安", "ki\u02c6", "hpp")).toBe("ki3");

    // Other notations, nlFuzzy, and ellipsis preservation
    expect(formatHakkaCertReading("四縣", "fadˋ seuˊ", "toneless")).toBe("fad seu");
    expect(formatHakkaCertReading("四縣", "fadˋ seuˊ", "ipa")).toBe("fat7 seu1");
    expect(formatHakkaCertReading("四縣", "fadˋ seuˊ", "ipa_value")).toBe("fat² seu²⁴");
    expect(formatHakkaCertReading("四縣", "fadˋ seuˊ", "ipa_chao")).toBe("fat˨ seu˨˦");
    expect(formatHakkaCertReading("四縣", "fadˋ seuˊ", "hkilang")).toBe("f\u0103t s\u00e9u");
    expect(formatHakkaCertReading("詔安", "nai simˇ", "hpp", true)).toBe("lai5 sim1");
    expect(formatHakkaCertReading("四縣", "...pienˋ", "hpp")).toBe("...pien3");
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
    expect(formatHppSyllable("id7", "hkilang", "hongkong-newterritories")).toBe("y\u012dt");
    expect(formatHppSyllable("???", "ipa", "huiyang")).toBe("???");
    expect(formatHppSequence("tian1 tan2", "ipa_value", "meixian", { sandhi: true })).toBe(
      "tʰian⁴⁵ tʰan¹¹",
    );
    expect(formatHppSequence("tian1 tan2", "hpp", "meixian", { sandhi: true })).toBe(
      "tian1* tan2",
    );
  });

  it("formats canonical HKILANG diacritics matching hakkastudies.org", () => {
    const hk = "hongkong-newterritories";
    // Six-tone minimal sets (Tone 1 acute, 2 macron, 3/5 breve U+0306, 4/6 grave)
    expect(formatHppSyllable("sa1", "hkilang", hk)).toBe("s\u00e1");
    expect(formatHppSyllable("sa2", "hkilang", hk)).toBe("s\u0101");
    expect(formatHppSyllable("sa3", "hkilang", hk)).toBe("s\u0103");
    expect(formatHppSyllable("sa5", "hkilang", hk)).toBe("s\u00e0");
    expect(formatHppSyllable("fad7", "hkilang", hk)).toBe("f\u0103t");
    expect(formatHppSyllable("fad8", "hkilang", hk)).toBe("f\u00e0t");
    expect(formatHppSyllable("gib7", "hkilang", hk)).toBe("g\u012dp");
    expect(formatHppSyllable("gib8", "hkilang", hk)).toBe("g\u00ecp");
    expect(formatHppSequence("bod7 mung5", "hkilang", hk)).toBe("b\u014ft m\u00f9ng");

    // Palatal zero-onset -> y-
    expect(formatHppSyllable("id7", "hkilang", hk)).toBe("y\u012dt");
    expect(formatHppSyllable("i1", "hkilang", hk)).toBe("y\u00ed");
    expect(formatHppSyllable("i5", "hkilang", hk)).toBe("y\u00ec");
    expect(formatHppSyllable("ia2", "hkilang", hk)).toBe("y\u0101");
    expect(formatHppSyllable("ien2", "hkilang", hk)).toBe("y\u0113n");
    expect(formatHppSyllable("ied7", "hkilang", hk)).toBe("y\u0115t");
    expect(formatHppSyllable("ied8", "hkilang", hk)).toBe("y\u00e8t");
    expect(formatHppSyllable("iug7", "hkilang", hk)).toBe("y\u016dk");
    expect(formatHppSyllable("iui1", "hkilang", hk)).toBe("y\u00fai");
    expect(formatHppSyllable("iu1", "hkilang", hk)).toBe("y\u00edu");
    expect(formatHppSyllable("iu5", "hkilang", hk)).toBe("y\u00ecu");

    // Open iu/ui (mark on first vowel) vs closed iun/iung/iut/iuk (mark on u)
    expect(formatHppSyllable("siu3", "hkilang", hk)).toBe("s\u012du");
    expect(formatHppSyllable("liu2", "hkilang", hk)).toBe("l\u012bu");
    expect(formatHppSyllable("sui3", "hkilang", hk)).toBe("s\u016di");
    expect(formatHppSyllable("gui5", "hkilang", hk)).toBe("g\u00f9i");
    expect(formatHppSyllable("ngiun2", "hkilang", hk)).toBe("ngi\u016bn");
    expect(formatHppSyllable("giung1", "hkilang", hk)).toBe("gi\u00fang");
    expect(formatHppSyllable("kiud7", "hkilang", hk)).toBe("ki\u016dt");
    expect(formatHppSyllable("ngiug8", "hkilang", hk)).toBe("ngi\u00f9k");

    // Complex rhymes
    expect(formatHppSyllable("ngai2", "hkilang", hk)).toBe("ng\u0101i");
    expect(formatHppSyllable("biang3", "hkilang", hk)).toBe("bi\u0103ng");
    expect(formatHppSyllable("liau5", "hkilang", hk)).toBe("li\u00e0u");
    expect(formatHppSyllable("ngioi5", "hkilang", hk)).toBe("ngi\u00f2i");
    expect(formatHppSyllable("giog7", "hkilang", hk)).toBe("gi\u014fk");
    expect(formatHppSyllable("heu2", "hkilang", hk)).toBe("h\u0113u");

    // Syllabic nasals, glottal zero-onset, neutral tone, and sandhi target
    expect(formatHppSyllable("m1", "hkilang", hk)).toBe("\u1e3f");
    expect(formatHppSyllable("m2", "hkilang", hk)).toBe("m\u0304");
    expect(formatHppSyllable("ng2", "hkilang", hk)).toBe("n\u0304g");
    expect(formatHppSyllable("ng3", "hkilang", hk)).toBe("n\u0306g");
    expect(formatHppSyllable("'iu1", "hkilang", hk)).toBe("\u00edu");
    expect(formatHppSyllable("e0", "hkilang", hk)).toBe("e");
    expect(formatHppSyllable("sa1*2", "hkilang", hk)).toBe("s\u0101");

    // Ensure breve (U+0306), never caron (U+030C)
    expect(formatHppSyllable("id7", "hkilang", hk).normalize("NFD")).toContain("\u0306");
    expect(formatHppSyllable("id7", "hkilang", hk).normalize("NFD")).not.toContain("\u030c");

    // Numeric 1-6 HKILANG mode
    expect(formatHppSequence("ngid7 teu2 ngied8 gong1 sia5", "hkilang_numeric", hk)).toBe(
      "ngit5 teu2 ngiet6 gong1 sia4",
    );
    expect(formatHppSequence("bod7 mung5", "hkilang_numeric", "meixian")).toBe("bot5 mung4");
  });

  it("maps every NotationMode cleanly into NOTATION_FAMILIES without duplicates", () => {
    const familyModes = NOTATION_FAMILIES.flatMap((f) => f.styles.map((s) => s.mode));
    const labelModes = Object.keys(NOTATION_LABELS);
    expect(new Set(familyModes).size).toBe(familyModes.length);
    expect(new Set(familyModes)).toEqual(new Set(labelModes));
    expect(getNotationFamily("hkilang").id).toBe("hkilang");
    expect(getNotationFamily("hkilang_numeric").id).toBe("hkilang");
    expect(getNotationFamily("ipa_chao").id).toBe("ipa");
    expect(getNotationFamily("gd").id).toBe("gd");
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

  it("formats one form's citation tone without deduplicating readings", () => {
    expect(formatFormTone("1", "44", {}, "zh-Hant")).toBe("陰平 44");
    expect(formatFormTone("5", "53", { "5": "53" }, "zh-Hant")).toBe("去聲 53");
    expect(
      formatFormTone("5", "54", { "5": "54", "6": "21" }, "zh-Hant"),
    ).toBe("陰去 54");
    expect(formatFormTone("3", "31", {}, "zh-Hans")).toBe("上声 31");
    expect(formatFormTone("", "5", {}, "zh-Hant")).toBe("5");
  });

  it("preserves explicit MOE literary/colloquial markers", () => {
    expect(splitMoeReadingMarkers("fa⁵⁵文")).toEqual([
      { reading: "fa⁵⁵", marker: "文" },
    ]);
    expect(splitMoeReadingMarkers("fa⁵⁵文/vag⁵白")).toEqual([
      { reading: "fa⁵⁵", marker: "文" },
      { reading: "vag⁵", marker: "白" },
    ]);
    expect(splitMoeReadingMarkers("gau²⁴")).toEqual([{ reading: "gau²⁴" }]);
  });
});
