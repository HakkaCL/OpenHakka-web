import { describe, expect, it, vi } from "vitest";
import {
  buildEntryBibtex,
  buildEntryCitations,
  buildSiteCitation,
  CITATION_FORMATS,
} from "../citation";
import { getLicenseHref, resolveSourceAttribution } from "../provenance";
import { formatShortDialectTag } from "../../i18n/dialectName";

describe("formatShortDialectTag", () => {
  it("produces unique collision-free English short tags for all 11 core dialects", () => {
    const dialects: Array<[string, string]> = [
      ["huiyang", "Standard Huiyang"],
      ["huiyang-1987", "Huiyang (1987)"],
      ["huiyang-danshui", "Huiyang Danshui"],
      ["hongkong-newterritories", "Hong Kong NT"],
      ["shenzhen-baoan", "Shenzhen Bao'an"],
      ["huidong-daling", "Huidong Daling"],
      ["meixian", "Meixian"],
      ["dabu-baihou", "Dabu Baihou"],
      ["xingning", "Xingning"],
      ["wuhua", "Wuhua"],
      ["changting", "Changting"],
    ];

    const tags = dialects.map(([slug, nameEn]) => formatShortDialectTag(slug, nameEn, "en"));
    expect(new Set(tags).size).toBe(dialects.length);
    expect(tags).toEqual(["HY", "HY87", "DS", "HK", "BA", "HD", "MX", "DB", "XN", "WH", "CT"]);
  });
});

describe("buildEntryCitations & buildEntryBibtex", () => {
  it("emits only the OpenHakka entry when no external sources are present", () => {
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(
        {
          key: "openhakka_dict_test",
          title: "發夢",
          path: "/word/%E7%99%BC%E5%A4%A2",
          builtAt: "2027-03-14T10:00:00Z",
          sources: { hasCoreRecord: true, glossSources: ["OpenHakka 詞義庫"] },
        },
        fmt,
      );
      expect(items).toHaveLength(1);
      expect(items[0].id).toBe("openhakka_dict_test");
      expect(items[0].text).toContain("2027");
      expect(items[0].text).toContain("https://openhakka.com/word/%E7%99%BC%E5%A4%A2");
      expect(items[0].text).toContain("OpenHakka Dictionary");
      expect(items[0].text).not.toMatch(/Open Dictionary|Open Multi-Dialect/);
    }
    const bib = buildEntryBibtex({
      key: "openhakka_dict_test",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-03-14T10:00:00Z",
    });
    expect(bib.split("\n\n")).toHaveLength(1);
    expect(bib).not.toContain("note =");
  });

  it("dynamically filters sources across all 5 formats (APA, MLA, LSA, GB/T 7714, BibTeX)", () => {
    const opts = {
      key: "openhakka_dict_sub",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-01-01T00:00:00Z",
      sources: {
        hasCoreRecord: true,
        glossSources: ["梅惠客家話詞表（薪典及貢獻者）"],
        histLexSources: ["rey1926" as const],
      },
    };
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(opts, fmt);
      expect(items.map((x) => x.id)).toEqual([
        "openhakka_dict_sub",
        "syndict2026meihui",
        "rey1926",
      ]);
    }
    expect(buildEntryCitations(opts, "apa")[1].text).toContain("SynDict and contributors. (2026).");
    expect(buildEntryCitations(opts, "mla")[2].text).toContain("Rey, Charles.");
    expect(buildEntryCitations(opts, "lsa")[2].text).toContain("Rey, Charles. 1926.");
    expect(buildEntryCitations(opts, "gbt7714")[2].text).toContain("REY C.");
    expect(buildEntryCitations(opts, "bibtex")[2].text).toContain("@book{rey1926,");
  });

  it("adds the access date to OpenHakka entry citations using each format's conventions", () => {
    const opts = {
      key: "openhakka_entry_access",
      title: "教",
      path: "/char/%E6%95%99",
      builtAt: "2027-09-05T00:00:00Z",
      accessedAt: "2027-09-05",
      sources: { hasCoreRecord: true, glossSources: ["梅惠客家話詞表（薪典及貢獻者）"] },
    };
    const itemsByFormat = Object.fromEntries(
      CITATION_FORMATS.map((fmt) => [fmt, buildEntryCitations(opts, fmt)]),
    );
    const entryUrl = "https://openhakka.com/char/%E6%95%99";

    expect(itemsByFormat.apa[0].text).toContain(
      `Retrieved September 5, 2027, from ${entryUrl}`,
    );
    expect(itemsByFormat.mla[0].text).toContain("Accessed 5 Sept. 2027.");
    expect(itemsByFormat.lsa[0].text).toContain(`${entryUrl} (accessed 5 September 2027).`);
    expect(itemsByFormat.gbt7714[0].text).toContain(`2027[2027-09-05]. ${entryUrl}.`);
    expect(itemsByFormat.bibtex[0].text).toContain("urldate = {2027-09-05}");

    // Only OpenHakka's own website citation gets the access date; upstream
    // bibliographic entries keep their own publication forms.
    for (const fmt of CITATION_FORMATS) {
      expect(itemsByFormat[fmt][1].text).not.toContain("2027-09-05");
    }
  });

  it("emits separate deduplicated BibTeX entries for all supported upstream sources", () => {
    const bib = buildEntryBibtex({
      key: "openhakka_dict_multi",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-01-01T00:00:00Z",
      sources: {
        hasCoreRecord: true,
        glossSources: ["OpenHakka 詞義庫", "梅惠客家話詞表（薪典及貢獻者）", "維基詞典（客語）", "CC-CEDICT"],
        exampleSources: ["Wiktionary", "梅惠客家話詞表（薪典及貢獻者）"],
        hasHkilang: true,
        hasCldf: true,
        hasMcpdict: true,
        histLexSources: ["rey1926", "maciver1926"],
        hasMoe: true,
        hasHakkaCert: true,
      },
    });
    const blocks = bib.split("\n\n");
    const keys = blocks.map((b) => /^@(?:misc|book)\{([^,]+),/.exec(b)?.[1]);
    expect(keys).toEqual([
      "openhakka_dict_multi",
      "syndict2026meihui",
      "wiktionary_zh",
      "cc_cedict",
      "wiktionary_en",
      "hkilang_tts",
      "hakkacl_cldf",
      "mcpdict",
      "rey1926",
      "maciver1926",
      "moe_taiwan_hakka",
      "hakka_cert_115",
    ]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(bib).not.toMatch(/中華民國|中华民国|R\.O\.C\.|Republic of China/i);
  });

  it("omits OpenHakka authorship on pure verbatim fallback entries across all formats", () => {
    const fallbackOpts = {
      key: "openhakka_multi",
      title: "例詞",
      path: "/word/%E4%BE%8B%E8%A9%9E",
      builtAt: "2027-01-01T00:00:00Z",
      sources: { hasCoreRecord: false, hasMoe: true, hasHakkaCert: true, histLexSources: ["rey1926" as const] },
    };
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(fallbackOpts, fmt);
      expect(items.map((x) => x.id)).toEqual(["rey1926", "moe_taiwan_hakka", "hakka_cert_115"]);
      for (const item of items) {
        expect(item.text).toContain("OpenHakka");
        expect(item.text).not.toMatch(/OpenHakka \/ HakkaCL|中華民國|中华民国|R\.O\.C\./i);
      }
    }
  });

  it("builds site-wide citations across all 5 formats", () => {
    for (const fmt of CITATION_FORMATS) {
      const text = buildSiteCitation(fmt, "1.0.0", "2027-01-01T00:00:00Z");
      expect(text).toContain("2027");
      expect(text).toContain("1.0.0");
      expect(text).toContain("https://openhakka.com");
      expect(text).toContain("OpenHakka Dictionary");
      expect(text).not.toMatch(/Open Dictionary|Open Multi-Dialect/);
      expect(text).not.toMatch(/中華民國|中华民国|R\.O\.C\./i);
    }
    expect(buildSiteCitation("lsa", "1.0.0", "2027-01-01T00:00:00Z")).toContain("HakkaCL. 2027.");
    expect(buildSiteCitation("gbt7714", "1.0.0", "2027-01-01T00:00:00Z")).toContain("[DB/OL]");
  });

  it("adds the access date to site-wide citations using each format's conventions", () => {
    const builtAt = "2027-01-01T00:00:00Z";
    const accessDate = "2027-01-01";

    expect(buildSiteCitation("apa", "1.0.0", builtAt, accessDate)).toContain(
      "Retrieved January 1, 2027, from https://openhakka.com",
    );
    expect(buildSiteCitation("mla", "1.0.0", builtAt, accessDate)).toContain(
      "https://openhakka.com. Accessed 1 Jan. 2027.",
    );
    expect(buildSiteCitation("lsa", "1.0.0", builtAt, accessDate)).toContain(
      "https://openhakka.com (accessed 1 January 2027).",
    );
    expect(buildSiteCitation("gbt7714", "1.0.0", builtAt, accessDate)).toContain(
      "2027[2027-01-01]. https://openhakka.com.",
    );
    expect(buildSiteCitation("bibtex", "1.0.0", builtAt, accessDate)).toContain(
      "urldate = {2027-01-01}",
    );
  });

  it("defaults access dates to the current calendar day", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2027, 2, 4, 12, 0, 0));
      const items = buildEntryCitations(
        {
          key: "openhakka_today",
          title: "發夢",
          path: "/word/%E7%99%BC%E5%A4%A2",
          builtAt: "2027-01-01T00:00:00Z",
          sources: { hasCoreRecord: true, glossSources: ["OpenHakka 詞義庫"] },
        },
        "gbt7714",
      );
      expect(items[0].text).toContain("2027[2027-03-04]");
      expect(buildSiteCitation("mla", "1.0.0", "2027-01-01T00:00:00Z")).toContain(
        "Accessed 4 Mar. 2027.",
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("resolveSourceAttribution & getLicenseHref", () => {
  it("resolves known licenses across locales", () => {
    expect(getLicenseHref("CC BY-SA 4.0")).toBe("https://creativecommons.org/licenses/by-sa/4.0/");
    expect(getLicenseHref("CC BY-ND 3.0 臺灣")).toBe("https://creativecommons.org/licenses/by-nd/3.0/tw/");
    expect(getLicenseHref("CC BY-NC-ND 3.0 台湾")).toBe("https://creativecommons.org/licenses/by-nc-nd/3.0/tw/");
    expect(getLicenseHref("MIT")).toBe("https://opensource.org/license/mit");
    expect(getLicenseHref("CC0 1.0")).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
    expect(getLicenseHref("公有領域")).toBe("https://creativecommons.org/publicdomain/mark/1.0/");
    expect(getLicenseHref("Unknown")).toBeUndefined();
  });

  it("maps SynDict, Wiktionary, CC-CEDICT, Hakka Wikipedia, and OpenHakka cleanly", () => {
    const synZh = resolveSourceAttribution("梅惠客家話詞表（薪典及貢獻者）", "zh-Hant");
    expect(synZh.label).toBe("梅惠客家話詞表（薪典及貢獻者）");
    expect(synZh.href).toBe("https://zenodo.org/records/24754884");
    expect(synZh.license).toBe("CC BY-SA 4.0");

    const synOld = resolveSourceAttribution("梅惠客家話詞表 (CC BY-SA 4.0)", "en");
    expect(synOld.label).toBe("Meizhou–Huizhou Hakka Wordlist (SynDict & contributors)");
    expect(synOld.license).toBe("CC BY-SA 4.0");

    const zhWikt = resolveSourceAttribution("維基詞典（客語）", "zh-Hant", "發夢");
    expect(zhWikt.href).toBe("https://zh.wiktionary.org/wiki/%E7%99%BC%E5%A4%A2");
    expect(zhWikt.license).toBe("CC BY-SA 4.0");

    const enWiktEx = resolveSourceAttribution("Wiktionary", "en", "發夢");
    expect(enWiktEx.label).toBe("English Wiktionary");
    expect(enWiktEx.href).toBe("https://en.wiktionary.org/wiki/%E7%99%BC%E5%A4%A2");
    expect(enWiktEx.license).toBe("CC BY-SA 4.0");

    const cedict = resolveSourceAttribution("CC-CEDICT", "zh-Hans");
    expect(cedict.label).toBe("CC-CEDICT（MDBG）");
    expect(cedict.href).toBe("https://www.mdbg.net/chinese/dictionary?page=cc-cedict");

    const wiki = resolveSourceAttribution("客家語維基百科 (CC BY-SA 4.0)", "en");
    expect(wiki.label).toBe("Hakka Wikipedia");
    expect(wiki.href).toBe("https://hak.wikipedia.org/");

    const oh = resolveSourceAttribution("OpenHakka 詞義庫", "en");
    expect(oh.label).toBe("OpenHakka Glossary");
    expect(oh.license).toBe("CC BY 4.0");
  });
});
