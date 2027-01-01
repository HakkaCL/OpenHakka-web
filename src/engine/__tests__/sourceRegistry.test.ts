import { describe, expect, it } from "vitest";
import {
  getSourceMetadata,
  hasThirdPartySources,
  isOwnSource,
  isThirdPartySource,
  uniqueSources,
} from "../sourceRegistry";

describe("source registry ownership and details", () => {
  it("treats OpenHakka and HakkaCL datasets as own sources", () => {
    for (const sourceId of [
      "openhakka_core_glossary",
      "openhakka_pan_glossary",
      "to_hakka",
      "hakkacl_char_tables",
      "hakkacl_word_tables",
      "hakkacl_cldf",
      "hakkacl_hist_dicts",
    ] as const) {
      expect(isOwnSource(sourceId)).toBe(true);
      expect(hasThirdPartySources([sourceId])).toBe(false);
    }
  });

  it("treats external datasets as third-party", () => {
    for (const sourceId of [
      "syndict2026meihui",
      "wiktionary_zh",
      "wiktionary_en",
      "cc_cedict",
      "wikipedia_hak",
    ] as const) {
      expect(isThirdPartySource(sourceId)).toBe(true);
      expect(hasThirdPartySources([sourceId])).toBe(true);
    }
  });

  it("shows detail access for mixed values and deduplicates source IDs", () => {
    expect(hasThirdPartySources(["to_hakka", "syndict2026meihui"])).toBe(true);
    expect(
      uniqueSources(["openhakka_core_glossary", "syndict2026meihui", "openhakka_core_glossary"]),
    ).toEqual(["openhakka_core_glossary", "syndict2026meihui"]);
  });

  it("resolves canonical source metadata", () => {
    const syndict = getSourceMetadata("syndict2026meihui");
    expect(syndict.author).toBe("SynDict and contributors");
    expect(syndict.version).toBe("v2");
    expect(syndict.licenseUrl).toContain("creativecommons.org");
    expect(syndict.url).toBe("https://doi.org/10.5281/zenodo.24754884");
  });

});
