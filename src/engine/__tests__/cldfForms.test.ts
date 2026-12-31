import { describe, expect, it } from "vitest";
import type { CldfReading } from "../../types";

const fsSpec = "node:" + "fs";
const { readFileSync } = (await import(/* @vite-ignore */ fsSpec)) as {
  readFileSync: (path: string, encoding: "utf8") => string;
};

describe("shipped CLDF character forms", () => {
  it("are normalized readings with stable IDs, alignment, tone, and provenance", () => {
    const bucket = JSON.parse(
      readFileSync(`public/data/cldf_buckets/c${String("教".charCodeAt(0) % 256).padStart(3, "0")}.json`, "utf8"),
    ) as Record<string, CldfReading[]>;
    const readings = bucket["教"] ?? [];
    expect(readings.length).toBeGreaterThan(0);
    for (const reading of readings) {
      expect(typeof reading.id).toBe("string");
      expect(reading.id.length).toBeGreaterThan(0);
      expect(typeof reading.varietyId).toBe("string");
      expect(typeof reading.value).toBe("string");
      expect(typeof reading.form).toBe("string");
      expect(typeof reading.mc).toBe("string");
      expect(typeof reading.toneClass).toBe("string");
      expect(typeof reading.toneContour).toBe("string");
      expect(typeof reading.source).toBe("string");
      expect(typeof reading.license).toBe("string");
      expect("posterior" in reading).toBe(false);
    }
    expect(new Set(readings.map((reading) => reading.id)).size).toBe(readings.length);
    expect(readings.some((reading) => reading.mc === "見開二肴平")).toBe(true);
    expect(readings.some((reading) => reading.toneClass === "1")).toBe(true);
    expect(readings.some((reading) => reading.source === "huiyang_standard")).toBe(true);
    expect(readings.every((reading) => !reading.senses && !reading.usageLabels)).toBe(true);
  });

  it("publishes per-variety tone values for the unified readings table", () => {
    const manifest = JSON.parse(
      readFileSync("public/data/manifest.json", "utf8"),
    ) as {
      cldfRelease?: string;
      cldfVarieties: Array<{ id: string; toneValues?: Record<string, string> }>;
    };
    expect(manifest.cldfRelease).toBe("v0.1.4");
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
