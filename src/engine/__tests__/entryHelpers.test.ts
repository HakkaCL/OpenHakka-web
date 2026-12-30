import { describe, expect, it } from "vitest";
import type { CldfVarietyMeta, GlossSource, HakkaCertEntry, MoeEntry } from "../../types";
import {
  collapseTemporalVarieties,
  extractHanChars,
  extractHppOnsetToIpaBucket,
  matchHakkaCertGroup,
  matchMoeHeteronym,
  resolveGlossLayers,
  selectMacroDialectChips,
} from "../entryHelpers";

const MOE_FAT: MoeEntry = {
  title: "發",
  heteronyms: [
    {
      audio_id: "00599",
      pinyin: "四⃞bod² 海⃞bod⁵ 大⃞bud²¹ 平⃞bod² 安⃞bud²⁴ 南⃞bod²",
      definitions: [{ def: "富有。" }],
    },
    {
      audio_id: "02718",
      pinyin: "四⃞fad² 海⃞fad⁵ 大⃞fad²¹ 平⃞fad² 安⃞fad²⁴ 南⃞fad²",
      definitions: [{ def: "放射。" }],
    },
  ],
};

const CERT_FAT: HakkaCertEntry = {
  title: "發",
  items: [
    {
      lv: "中級",
      no: "17-3",
      rows: [
        { d: "四縣", hw: "發", py: "bodˋ", g: "富有" },
        { d: "詔安", hw: "發", py: "fadˊ", g: "富有" },
      ],
    },
  ],
};

describe("extractHanChars", () => {
  it("keeps CJK BMP and Extension characters while dropping punctuation and brackets", () => {
    expect(extractHanChars("鴨嫲蹄——無凹")).toEqual(["鴨", "嫲", "蹄", "無", "凹"]);
    expect(extractHanChars("鴉鵲教烏鷯，教去腳跳跳")).toEqual(["鴉", "鵲", "教", "烏", "鷯", "教", "去", "腳", "跳", "跳"]);
    expect(extractHanChars("緊……緊……")).toEqual(["緊", "緊"]);
    expect(extractHanChars("【𠊎】冇")).toEqual(["𠊎", "冇"]);
  });
});

describe("resolveGlossLayers", () => {
  it("keeps Grade-A curated senses primary and tucks lower grades into secondary", () => {
    const glosses: GlossSource[] = [
      { grade: "A", src: "OpenHakka", license: "CC BY 4.0", zh: "第一人稱單數代詞", en: "I; me" },
      { grade: "C", src: "Wiktionary", license: "CC BY-SA 4.0", zh: "舊義", en: "archaic" },
    ];
    const res = resolveGlossLayers({
      glosses,
      moeEntry: MOE_FAT,
      hakkaCertEntry: null,
      locale: "zh-Hant",
      preferVerbatimOverUnverified: true,
    });
    expect(res.primaryGlosses).toHaveLength(1);
    expect(res.primaryGlosses[0].grade).toBe("A");
    expect(res.secondaryGlosses).toHaveLength(1);
    expect(res.hasSubstantiveGloss).toBe(true);
    expect(res.isEnOnlyView).toBe(false);
  });

  it("folds uncurated char-level snippets behind verbatim dicts when requested", () => {
    const glosses: GlossSource[] = [
      { grade: "B", src: "核心字表簡釋", license: "CC BY-SA 4.0", zh: "車站", en: "station" },
    ];
    const charRes = resolveGlossLayers({
      glosses,
      moeEntry: MOE_FAT,
      hakkaCertEntry: null,
      locale: "zh-Hant",
      preferVerbatimOverUnverified: true,
    });
    expect(charRes.primaryGlosses).toEqual([]);
    expect(charRes.secondaryGlosses).toEqual(glosses);
    expect(charRes.hasSubstantiveGloss).toBe(true);

    const wordRes = resolveGlossLayers({
      glosses,
      moeEntry: MOE_FAT,
      hakkaCertEntry: null,
      locale: "zh-Hant",
      preferVerbatimOverUnverified: false,
    });
    expect(wordRes.primaryGlosses).toEqual(glosses);
    expect(wordRes.secondaryGlosses).toEqual([]);
  });

  it("marks EN-only and glossless entries as lacking substantive Chinese gloss", () => {
    const enOnly: GlossSource[] = [
      { grade: "C", src: "Wiktionary", license: "CC BY-SA 4.0", en: "to fall down" },
    ];
    const resZh = resolveGlossLayers({
      glosses: enOnly,
      moeEntry: null,
      hakkaCertEntry: null,
      locale: "zh-Hant",
    });
    expect(resZh.isEnOnlyView).toBe(true);
    expect(resZh.hasSubstantiveGloss).toBe(false);

    const resEn = resolveGlossLayers({
      glosses: enOnly,
      moeEntry: null,
      hakkaCertEntry: null,
      locale: "en",
    });
    expect(resEn.isEnOnlyView).toBe(false);
    expect(resEn.hasSubstantiveGloss).toBe(true);

    const empty = resolveGlossLayers({
      glosses: [],
      moeEntry: null,
      hakkaCertEntry: null,
      locale: "zh-Hant",
    });
    expect(empty.hasSubstantiveGloss).toBe(false);
    expect(empty.isEnOnlyView).toBe(false);
  });
});

describe("reading and heteronym helpers", () => {
  it("maps H++ onsets to canonical IPA map buckets", () => {
    expect(extractHppOnsetToIpaBucket("bod7")).toBe("p");
    expect(extractHppOnsetToIpaBucket("fad7")).toBe("f");
    expect(extractHppOnsetToIpaBucket("ngai2")).toBe("ŋ");
    expect(extractHppOnsetToIpaBucket("teu2")).toBe("tʰ");
    expect(extractHppOnsetToIpaBucket("do3")).toBe("t");
    expect(extractHppOnsetToIpaBucket("a1")).toBe("∅");
  });

  it("matches Moedict heteronyms and Hakka Cert groups by reading filter", () => {
    expect(matchMoeHeteronym(MOE_FAT.heteronyms[0].pinyin, "bod7")).toBe(true);
    expect(matchMoeHeteronym(MOE_FAT.heteronyms[1].pinyin, "bod7")).toBe(false);
    expect(matchMoeHeteronym(MOE_FAT.heteronyms[1].pinyin, "fad7")).toBe(true);
    expect(matchMoeHeteronym(MOE_FAT.heteronyms[0].pinyin, null)).toBe(true);

    expect(matchHakkaCertGroup(CERT_FAT.items[0].rows, "bod7")).toBe(true);
    expect(matchHakkaCertGroup(CERT_FAT.items[0].rows, "fad7")).toBe(true);
    expect(matchHakkaCertGroup(CERT_FAT.items[0].rows, "teu2")).toBe(false);
  });
});

describe("collapseTemporalVarieties", () => {
  it("folds diachronic snapshots into the matching modern base variety", () => {
    const mk = (
      lidx: number,
      name: string,
      tier: string,
      year: number,
      val: string,
    ): {
      lidx: number;
      v: CldfVarietyMeta;
      readings: Array<{ val: string; ipa: string; display: string }>;
    } => ({
      lidx,
      v: {
        id: name,
        name,
        subgroup: "客家話－粵臺片－梅惠小片",
        loc: "廣東/梅州",
        tier,
        lat: 24.3,
        lng: 116.1,
        year,
        isHist: false,
        isShe: false,
      },
      readings: [{ val, ipa: val, display: val }],
    });

    const collapsed = collapseTemporalVarieties([
      mk(1, "梅縣", "core", 2024, "pot7"),
      mk(229, "梅縣（1995）", "diachronic", 1995, "pot7"),
      mk(230, "梅縣（2020）", "diachronic", 2020, "pot7"),
      mk(2, "惠陽（標準）", "standard", 2024, "pot7"),
    ]);

    expect(collapsed.map((g) => g.v.name)).toEqual(["梅縣", "惠陽（標準）"]);
    expect(collapsed[0].foldedSnapshots.map((s) => s.year)).toEqual([1995, 2020]);
    expect(collapsed[1].foldedSnapshots).toEqual([]);
  });
});

describe("selectMacroDialectChips", () => {
  const mk = (slug: string) => ({ meta: { slug } });
  const all10 = [
    mk("huiyang"),
    mk("huiyang-danshui"),
    mk("hongkong-newterritories"),
    mk("shenzhen-baoan"),
    mk("huidong-daling"),
    mk("meixian"),
    mk("dabu-baihou"),
    mk("xingning"),
    mk("wuhua"),
    mk("changting"),
  ];

  it("passes through all chips unchanged when count <= maxCount", () => {
    const short = all10.slice(0, 4);
    const res = selectMacroDialectChips(short, "huiyang", 5);
    expect(res.visible.map((c) => c.meta.slug)).toEqual(short.map((c) => c.meta.slug));
    expect(res.total).toBe(4);
    expect(res.hasMore).toBe(false);
  });

  it("selects the 5 macro-region hubs in original order when count > 5", () => {
    const res = selectMacroDialectChips(all10, "huiyang", 5);
    expect(res.visible.map((c) => c.meta.slug)).toEqual([
      "huiyang",
      "hongkong-newterritories",
      "meixian",
      "dabu-baihou",
      "changting",
    ]);
    expect(res.total).toBe(10);
    expect(res.hasMore).toBe(true);
  });

  it("always retains a non-hub activeDialect inside the 5 visible chips", () => {
    const res = selectMacroDialectChips(all10, "huiyang-danshui", 5);
    expect(res.visible.map((c) => c.meta.slug)).toEqual([
      "huiyang",
      "huiyang-danshui",
      "hongkong-newterritories",
      "meixian",
      "dabu-baihou",
    ]);
    expect(res.hasMore).toBe(true);
  });
});
