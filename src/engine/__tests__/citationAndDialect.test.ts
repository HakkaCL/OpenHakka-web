import { describe, expect, it } from "vitest";
import { buildEntryBibtex } from "../citation";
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
});
