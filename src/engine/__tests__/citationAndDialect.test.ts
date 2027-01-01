import { describe, expect, it } from "vitest";
import { buildEntryBibtex } from "../citation";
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

describe("buildEntryBibtex", () => {
  it("derives the publication year dynamically from manifest.builtAt", () => {
    const bib = buildEntryBibtex({
      key: "openhakka_dict_test",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-03-14T10:00:00Z",
    });
    expect(bib).toContain("year = {2027}");
    expect(bib).toContain("https://openhakka.com/word/%E7%99%BC%E5%A4%A2");
  });

  it("includes dynamic upstream provenance notes on standard entries (Option A)", () => {
    const bib = buildEntryBibtex({
      key: "openhakka_dict_multi",
      title: "發夢",
      path: "/word/%E7%99%BC%E5%A4%A2",
      builtAt: "2027-01-01T00:00:00Z",
      sources: {
        hasCoreRecord: true,
        glossSources: ["OpenHakka 詞義庫", "梅惠客家話詞表（薪典及貢獻者）", "維基詞典（客語）", "CC-CEDICT"],
        exampleSources: ["Wiktionary", "梅惠客家話詞表（薪典及貢獻者）"],
        hasCldf: true,
        histLexSources: ["rey1926", "maciver1926"],
        hasMoe: true,
        hasHakkaCert: true,
      },
    });
    expect(bib).toContain("author = {{OpenHakka / HakkaCL Contributors}}");
    expect(bib).toContain("SynDict and contributors, 2026, DOI: 10.5281/zenodo.24754884, CC BY-SA 4.0");
    expect(bib).toContain("Chinese Wiktionary contributors via kaikki.org (CC BY-SA 4.0)");
    expect(bib).toContain("English Wiktionary contributors via kaikki.org (CC BY-SA 4.0)");
    expect(bib).toContain("CC-CEDICT / MDBG (CC BY-SA 4.0)");
    expect(bib).toContain("Hakka-CLDF comparative readings (HakkaCL, MCPDict, HKILANG; CC BY 4.0 / MIT)");
    expect(bib).toContain("Rey (1926) Hakka--French Dictionary");
    expect(bib).toContain("MacIver & MacKenzie (1926) Hakka--English Dictionary");
    expect(bib).toContain("Taiwan MOE Hakka Dictionary");
    expect(bib).toContain("Hakka Affairs Council Certification Vocabulary");
    expect(bib).toContain("Please also cite the primary source(s) used.");
    // Deduped: Zenodo note appears only once even when present in both glossSources & exampleSources
    expect(bib.split("DOI: 10.5281/zenodo.24754884").length - 1).toBe(1);
  });

  it("cites the primary dictionary directly on pure verbatim fallback entries", () => {
    const moeBib = buildEntryBibtex({
      key: "openhakka_moe",
      title: "亻厓",
      path: "/word/%E4%BA%BB%E5%B4%96",
      sources: { hasCoreRecord: false, hasMoe: true },
    });
    expect(moeBib).toContain("author = {{Taiwan Ministry of Education}}");
    expect(moeBib).toContain("CC BY-ND 3.0 TW");
    expect(moeBib).toContain("https://hakkadict.moe.edu.tw/");

    const certBib = buildEntryBibtex({
      key: "openhakka_cert",
      title: "食飯",
      path: "/word/%E9%A3%9F%E9%A3%AF",
      sources: { hasCoreRecord: false, hasHakkaCert: true },
    });
    expect(certBib).toContain("author = {{Hakka Affairs Council (Taiwan)}}");
    expect(certBib).toContain("CC BY-NC-ND 3.0 TW");

    const reyBib = buildEntryBibtex({
      key: "openhakka_rey",
      title: "麩楊",
      path: "/word/%E9%BA%A9%E6%A5%8A",
      sources: { hasCoreRecord: false, histLexSources: ["rey1926"] },
    });
    expect(reyBib).toContain("@book{openhakka_rey");
    expect(reyBib).toContain("author = {Rey, Charles}");
    expect(reyBib).toContain("year = {1926}");

    const macBib = buildEntryBibtex({
      key: "openhakka_mac",
      title: "山鰗鰍",
      path: "/word/%E5%B1%B1%E9%B0%97%E9%B0%8D",
      sources: { hasCoreRecord: false, histLexSources: ["maciver1926"] },
    });
    expect(macBib).toContain("@book{openhakka_mac");
    expect(macBib).toContain("author = {MacIver, Donald and MacKenzie, M. C.}");

    const multiBib = buildEntryBibtex({
      key: "openhakka_multi",
      title: "例詞",
      path: "/word/%E4%BE%8B%E8%A9%9E",
      builtAt: "2027-01-01T00:00:00Z",
      sources: { hasCoreRecord: false, hasMoe: true, histLexSources: ["rey1926"] },
    });
    expect(multiBib).toContain("Verbatim Reference Compilation");
    expect(multiBib).toContain("Taiwan MOE Hakka Dictionary");
    expect(multiBib).toContain("Rey (1926)");
    expect(multiBib).toContain("Please cite the primary source(s) directly.");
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
