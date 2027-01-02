import { describe, expect, it, vi } from "vitest";
import {
  buildEntryBibtex,
  buildEntryCitations,
  buildGlossaryCitation,
  buildSiteCitation,
  CITATION_FORMATS,
  type EntryCitationOpts,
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
          sources: { hasCoreRecord: true, glossSources: [] },
        },
        fmt,
      );
      expect(items).toHaveLength(1);
      expect(items[0].id).toBe("openhakka_dict_test");
      expect(items[0].text).toContain("2027");
      expect(items[0].text).toContain("https://openhakka.com/word/%E7%99%BC%E5%A4%A2");
      expect(items[0].text).toContain("OpenHakka Dictionary");
      expect(items[0].text).not.toMatch(/Open Dictionary|Open Multi-Dialect/);
      expect(items[0].labelEn).toContain("website & editorial compilation");
      expect(items[0].license).toBe("CC BY-SA 4.0 (compilation)");
    }
    const bib = buildEntryBibtex({
      key: "openhakka_dict_test",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-03-14T10:00:00Z",
      sources: { hasCoreRecord: true, glossSources: [] },
    });
    expect(bib.split("\n\n")).toHaveLength(1);
    expect(bib).toContain(
      "note = {OpenHakka website and original editorial compilation (excluding third-party content): CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Full attribution: https://openhakka.com/about\\#sources.}",
    );
  });

  it("emits a dedicated OpenHakka Glossary citation and separates HakkaCL datasets from third-party text", () => {
    const opts = {
      key: "openhakka_gloss_test",
      title: "落水",
      path: "/word/%E8%90%BD%E6%B0%B4",
      builtAt: "2027-01-02T00:00:00Z",
      releases: { glossary: "v0.1.3" },
      sources: { hasCoreRecord: true, glossSources: ["OpenHakka 詞義庫"], exampleSources: ["OpenHakka"] },
    };
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(opts, fmt);
      expect(items.map((x) => x.id)).toEqual(["openhakka_gloss_test", "openhakka_glossary"]);
      expect(items[0].license).toBe("CC BY-SA 4.0 (compilation)");
      expect(items[0].text).toContain("HakkaCL standalone datasets used on this page: OpenHakka Glossary v0.1.3 — CC BY 4.0");
      expect(items[0].text).not.toContain("third-party definitions");
      expect(items[1].license).toBe("CC BY 4.0");
      expect(items[1].text).toContain("https://github.com/HakkaCL/OpenHakka-Glossary");
      expect(items[1].text).toMatch(fmt === "bibtex" ? /version = \{0\.1\.3\}/ : /Version 0\.1\.3/);
    }
    const bib = buildEntryBibtex(opts);
    expect(bib).toContain("@misc{openhakka_glossary,");
    expect(bib).toContain("OpenHakka Glossary: Pan-Hakka Vernacular Glossary and Hakka--English Parallel Corpus");

    // Mixed entry: HakkaCL dataset and third-party source stay cleanly separated in primary note.
    const mixed = buildEntryCitations(
      {
        key: "openhakka_mixed_test",
        title: "天光日",
        path: "/word/%E5%A4%A9%E5%85%89%E6%97%A5",
        builtAt: "2027-01-02T00:00:00Z",
        releases: { glossary: "v0.1.3" },
        sources: {
          hasCoreRecord: true,
          glossSources: ["OpenHakka 詞義庫", "梅惠客家話詞表（薪典及貢獻者）"],
        },
      },
      "apa",
    );
    expect(mixed[0].text).toContain("HakkaCL standalone datasets used on this page: OpenHakka Glossary v0.1.3 — CC BY 4.0");
    expect(mixed[0].text).toContain("This page contains material from: Meizhou–Huizhou Hakka Wordlist (SynDict and contributors) — CC BY-SA 4.0");
    expect(mixed[0].text).not.toContain("This page contains material from: OpenHakka Glossary");
  });

  it("builds standalone OpenHakka Glossary citations separately from the website", () => {
    for (const fmt of CITATION_FORMATS) {
      const text = buildGlossaryCitation(fmt, "v0.1.3");
      expect(text).toContain("https://github.com/HakkaCL/OpenHakka-Glossary");
      expect(text).toMatch(fmt === "bibtex" ? /version = \{0\.1\.3\}/ : /Version 0\.1\.3/);
      expect(text).not.toContain("urldate");
      expect(text).not.toContain("openhakka.com");
    }
    expect(buildGlossaryCitation("bibtex", "v0.1.3")).toContain("@misc{openhakka_glossary,");
  });

  it("does not claim an OpenHakka glossary when glosses are all from upstream sources", () => {
    const opts = {
      key: "openhakka_dict_syndict_only",
      title: "天光日",
      path: "/word/%E5%A4%A9%E5%85%89%E6%97%A5",
      builtAt: "2027-01-01T00:00:00Z",
      accessedAt: "2027-01-01",
      sources: {
        hasCoreRecord: true,
        glossSources: ["梅惠客家話詞表（薪典及貢獻者）"],
      },
    };
    for (const fmt of CITATION_FORMATS) {
      const [primary, syndict] = buildEntryCitations(opts, fmt);
      expect(primary.labelEn).toBe("OpenHakka Dictionary — website & editorial compilation");
      expect(primary.license).toBe("CC BY-SA 4.0 (compilation)");
      expect(primary.text).toContain(
        "OpenHakka does not claim authorship of third-party definitions or other third-party material.",
      );
      expect(primary.text).toContain(
        "Meizhou–Huizhou Hakka Wordlist (SynDict and contributors) — CC BY-SA 4.0",
      );
      expect(primary.text).not.toContain("OpenHakka original glossary");
      expect(primary.text).not.toContain("glossary: CC BY 4.0");
      expect(syndict.license).toBe("CC BY-SA 4.0");
    }

    const bib = buildEntryBibtex(opts);
    const blocks = bib.split("\n\n");
    expect(blocks[0]).toContain("@misc{openhakka_dict_syndict_only,");
    expect(blocks[0]).toContain("This page contains material from:");
    expect(blocks[0]).toContain("Meizhou–Huizhou Hakka Wordlist (SynDict and contributors) — CC BY-SA 4.0");
    expect(blocks[0]).not.toContain("OpenHakka original glossary");
    expect(blocks[0]).not.toContain("glossary: CC BY 4.0");

    const syndictBib = blocks.find((block) => block.startsWith("@misc{syndict2026meihui,"));
    expect(syndictBib).toContain("version = {v2}");
    expect(syndictBib).toContain(
      "Copyright 2026 SynDict and contributors. CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)",
    );
    expect(syndictBib).not.toContain("urldate");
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
        "hakkacl_hist_dicts",
        "rey1926",
      ]);
    }
    const byId = (fmt: (typeof CITATION_FORMATS)[number], id: string) =>
      buildEntryCitations(opts, fmt).find((item) => item.id === id);
    expect(byId("apa", "syndict2026meihui")?.text).toContain("SynDict and contributors. (2026).");
    expect(byId("mla", "rey1926")?.text).toContain("Rey, Charles.");
    expect(byId("lsa", "rey1926")?.text).toContain("Rey, Charles. 1926.");
    expect(byId("gbt7714", "rey1926")?.text).toContain("REY C.");
    expect(byId("bibtex", "rey1926")?.text).toContain("@book{rey1926,");
  });

  it("cites upstream sources recorded only in field provenance", () => {
    const opts: EntryCitationOpts = {
      key: "openhakka_dict_provenance_only",
      title: "啜逞",
      path: "/word/%E5%95%9C%E9%80%9E",
      builtAt: "2027-01-01T00:00:00Z",
      accessedAt: "2027-01-01",
      sources: {
        hasCoreRecord: true,
        provenanceSources: ["openhakka_core_glossary", "syndict2026meihui"],
      },
    };
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(opts, fmt);
      expect(items.map((item) => item.id)).toEqual([
        "openhakka_dict_provenance_only",
        "openhakka_glossary",
        "syndict2026meihui",
      ]);
    }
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

    // SynDict is a fixed DOI dataset, so its bibliographic entry keeps its
    // publication form rather than receiving a retrieval date.
    for (const fmt of CITATION_FORMATS) {
      expect(itemsByFormat[fmt][1].text).not.toContain("2027-09-05");
    }
  });

  it("adds each used HakkaCL core dataset with the manifest release version", () => {
    const opts = {
      key: "openhakka_core_sets",
      title: "教",
      path: "/char/%E6%95%99",
      builtAt: "2027-01-01T00:00:00Z",
      accessedAt: "2027-01-01",
      releases: {
        cldf: "v0.1.5",
        toHakka: "v0.2.1",
        charTables: "v1.0.1",
        wordTables: "v1.0.1",
      },
      sources: {
        hasCoreRecord: true,
        glossSources: ["OpenHakka 詞義庫"],
        hasCldf: true,
        usesToHakka: true,
        usesCharTables: true,
        usesWordTables: true,
      },
    };
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(opts, fmt);
      expect(items.map((item) => item.id)).toEqual([
        "openhakka_core_sets",
        "to_hakka",
        "hakkacl_char_tables",
        "hakkacl_word_tables",
        "openhakka_glossary",
        "hakkacl_cldf",
      ]);
      const toHakka = items.find((item) => item.id === "to_hakka");
      const charTables = items.find((item) => item.id === "hakkacl_char_tables");
      const wordTables = items.find((item) => item.id === "hakkacl_word_tables");
      const cldf = items.find((item) => item.id === "hakkacl_cldf");
      expect(toHakka?.text).toMatch(fmt === "bibtex" ? /version = \{0\.2\.1\}/ : /Version 0\.2\.1/);
      expect(charTables?.text).toMatch(
        fmt === "bibtex" ? /version = \{1\.0\.1\}/ : /Version 1\.0\.1/,
      );
      expect(wordTables?.text).toMatch(
        fmt === "bibtex" ? /version = \{1\.0\.1\}/ : /Version 1\.0\.1/,
      );
      expect(cldf?.text).toMatch(fmt === "bibtex" ? /version = \{0\.1\.5\}/ : /Version 0\.1\.5/);
    }

    const onlyToHakka = buildEntryCitations(
      {
        key: "openhakka_to_hakka_only",
        title: "教",
        path: "/char/%E6%95%99",
        accessedAt: "2027-01-01",
        sources: { hasCoreRecord: true, usesToHakka: true },
      },
      "apa",
    );
    expect(onlyToHakka.map((item) => item.id)).toEqual([
      "openhakka_to_hakka_only",
      "to_hakka",
    ]);
  });

  it("cites the historical snapshot with only the used dictionary versions", () => {
    const opts = {
      key: "openhakka_hist_snapshot",
      title: "例",
      path: "/char/%E4%BE%8B",
      builtAt: "2027-01-01T00:00:00Z",
      accessedAt: "2027-01-01",
      releases: {
        histDicts: "snapshot-2027.02.01",
        histDictsVersions: { rey1926: "0.6.0" },
      },
      sources: { hasCoreRecord: true, histLexSources: ["rey1926" as const] },
    };
    for (const fmt of CITATION_FORMATS) {
      const items = buildEntryCitations(opts, fmt);
      expect(items.map((item) => item.id)).toEqual([
        "openhakka_hist_snapshot",
        "hakkacl_hist_dicts",
        "rey1926",
      ]);
      const histDataset = items.find((item) => item.id === "hakkacl_hist_dicts");
      expect(histDataset?.license).toBe("CC BY 4.0");
      expect(histDataset?.text).toContain(
        fmt === "bibtex" ? "version = {snapshot-2027.02.01}" : "Snapshot 2027.02.01",
      );
      expect(histDataset?.text).toContain("rey1926 v0.6.0");
      expect(histDataset?.text).not.toContain("maciver1926");
    }
    const bib = buildEntryBibtex(opts);
    expect(bib).toContain("@misc{hakkacl_hist_dicts,");
    expect(bib).toContain("version = {snapshot-2027.02.01}");
    expect(bib).toContain("note = {rey1926 v0.6.0; CC BY 4.0}");
  });

  it("adds retrieval dates to undated dynamic online sources but not fixed DOI datasets", () => {
    const opts = {
      key: "openhakka_web_sources",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-01-01T00:00:00Z",
      accessedAt: "2027-09-05",
      sources: {
        hasCoreRecord: true,
        glossSources: ["維基詞典（客語）", "梅惠客家話詞表（薪典及貢獻者）"],
      },
    };
    const byId = (fmt: (typeof CITATION_FORMATS)[number], id: string) =>
      buildEntryCitations(opts, fmt).find((item) => item.id === id);
    expect(byId("apa", "wiktionary_zh")?.text).toContain(
      "Retrieved September 5, 2027, from https://zh.wiktionary.org/",
    );
    expect(byId("mla", "wiktionary_zh")?.text).toContain(
      "https://zh.wiktionary.org/. Accessed 5 Sept. 2027.",
    );
    expect(byId("lsa", "wiktionary_zh")?.text).toContain(
      "https://zh.wiktionary.org/ (accessed 5 September 2027).",
    );
    expect(byId("gbt7714", "wiktionary_zh")?.text).toContain(
      "[2027-09-05]. https://zh.wiktionary.org/.",
    );
    const bib = buildEntryBibtex(opts);
    const blocks = bib.split("\n\n");
    const wiktionary = blocks.find((block) => block.startsWith("@misc{wiktionary_zh,"));
    const syndict = blocks.find((block) => block.startsWith("@misc{syndict2026meihui,"));
    expect(wiktionary).toContain("urldate = {2027-09-05}");
    expect(syndict).not.toContain("urldate");
  });

  it("emits separate deduplicated BibTeX entries for all supported upstream sources", () => {
    const bib = buildEntryBibtex({
      key: "openhakka_dict_multi",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-01-01T00:00:00Z",
      sources: {
        hasCoreRecord: true,
        glossSources: [
          "OpenHakka 詞義庫",
          "梅惠客家話詞表（薪典及貢獻者）",
          "臺灣四縣腔‧海陸腔客語辭典（徐兆泉）",
          "維基詞典（客語）",
          "CC-CEDICT",
        ],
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
      "openhakka_glossary",
      "syndict2026meihui",
      "hsu2009tiengong",
      "wiktionary_zh",
      "cc_cedict",
      "wiktionary_en",
      "hkilang_tts",
      "hakkacl_cldf",
      "mcpdict",
      "hakkacl_hist_dicts",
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
      expect(items.map((x) => x.id)).toEqual([
        "hakkacl_hist_dicts",
        "rey1926",
        "moe_taiwan_hakka",
        "hakka_cert_115",
      ]);
      for (const item of items) {
        expect(item.text).not.toMatch(/OpenHakka \/ HakkaCL|中華民國|中华民国|R\.O\.C\./i);
      }
      expect(items.find((x) => x.id === "rey1926")?.text).toContain("OpenHakka");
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
    expect(oh.href).toBe("https://github.com/HakkaCL/OpenHakka-Glossary");
    expect(oh.license).toBe("CC BY 4.0");

    const hsu = resolveSourceAttribution("臺灣四縣腔‧海陸腔客語辭典（徐兆泉）", "en");
    expect(hsu.label).toBe("Dictionary of Taiwan Sixian & Hailu Hakka (Hsu, 2009)");
    expect(hsu.href).toBe("https://github.com/Taiwanese-Corpus/moedict-data-tiengong");
    expect(hsu.license).toBe("CC BY-SA 4.0");
  });

  it("formats Hsu (2009) Tiengong citations with ISBN, CC BY-SA 4.0, and URL across all 5 formats", () => {
    const opts = {
      key: "openhakka_hsu_test",
      title: "河背",
      path: "/word/%E6%B2%B3%E8%83%8C",
      builtAt: "2027-01-02T00:00:00Z",
      sources: {
        hasCoreRecord: true,
        glossSources: ["臺灣四縣腔‧海陸腔客語辭典（徐兆泉）"],
      },
    };
    for (const fmt of CITATION_FORMATS) {
      const item = buildEntryCitations(opts, fmt).find((x) => x.id === "hsu2009tiengong");
      expect(item).toBeDefined();
      expect(item?.license).toBe("CC BY-SA 4.0");
      expect(item?.text).toContain("978-957-638-715-9");
      expect(item?.text).toContain("CC BY-SA 4.0");
      expect(item?.text).toContain("Taiwanese-Corpus/moedict-data-tiengong");
    }
    const bib = buildEntryBibtex(opts);
    expect(bib).toContain("@book{hsu2009tiengong,");
    expect(bib).toContain("isbn = {978-957-638-715-9}");
  });
});
