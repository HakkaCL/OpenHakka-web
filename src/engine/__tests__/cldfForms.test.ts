import { describe, expect, it } from "vitest";
import type { CldfFormTuple } from "../../types";

const fsSpec = "node:" + "fs";
const { readFileSync } = (await import(/* @vite-ignore */ fsSpec)) as {
  readFileSync: (path: string, encoding: "utf8") => string;
};

describe("shipped CLDF character forms", () => {
  it("carry alignment, tone, and provenance fields without posterior scores", () => {
    const bucket = JSON.parse(
      readFileSync(`public/data/cldf_buckets/c${String("教".charCodeAt(0) % 256).padStart(3, "0")}.json`, "utf8"),
    ) as Record<string, CldfFormTuple[]>;
    const forms = bucket["教"] ?? [];
    expect(forms.length).toBeGreaterThan(0);
    for (const form of forms) {
      expect(form).toHaveLength(8);
      expect(typeof form[3]).toBe("string");
      expect(typeof form[4]).toBe("string");
      expect(typeof form[6]).toBe("string");
      expect(typeof form[7]).toBe("string");
    }
    expect(forms.some((form) => form[3] === "見開二肴平")).toBe(true);
    expect(forms.some((form) => form[4] === "1")).toBe(true);
    expect(forms.some((form) => form[6] === "huiyang_standard")).toBe(true);
  });

  it("publishes per-variety tone values for the unified readings table", () => {
    const manifest = JSON.parse(
      readFileSync("public/data/manifest.json", "utf8"),
    ) as { cldfVarieties: Array<{ id: string; toneValues?: Record<string, string> }> };
    const huiyang = manifest.cldfVarieties.find((variety) => variety.id === "huiyang");
    expect(huiyang?.toneValues?.["1"]).toBe("44");
    expect(huiyang?.toneValues?.["5"]).toBe("53");
    const hongKong = manifest.cldfVarieties.find(
      (variety) => variety.id === "hongkong-newterritories",
    );
    expect(hongKong?.toneValues?.["1"]).toBe("13");
    expect(hongKong?.toneValues?.["5"]).toBe("53");
  });
});
