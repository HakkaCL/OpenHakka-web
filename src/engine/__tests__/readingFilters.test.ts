import { describe, expect, it } from "vitest";
import type { DisplayReading } from "../readingFilters";
import {
  hasReadingFilter,
  readingBucket,
  readingMatchesFilter,
  type ReadingFilter,
} from "../readingFilters";

const base = {
  varietyId: "huiyang",
  source: "test",
  license: "CC BY 4.0",
};

const levelTone: DisplayReading = {
  ...base,
  id: "c_huiyang_CHAR_U6559_0",
  value: "kau1",
  form: "kau",
  mc: "見開二肴平",
  toneClass: "1",
  toneContour: "44",
  display: "gau1",
};

const departingTone: DisplayReading = {
  ...base,
  id: "c_huiyang_CHAR_U6559_1",
  value: "kau5",
  form: "kau",
  mc: "見開二肴去",
  toneClass: "5",
  toneContour: "53",
  display: "gau5",
};

describe("shared reading filters", () => {
  const reading = (mc: string | null, bucket: string | null): ReadingFilter => ({
    mc,
    bucket,
    colorMode: "reading",
    locale: "zh-Hant",
  });

  it("uses the displayed reading for reading-mode buckets", () => {
    expect(readingBucket(levelTone, "reading", "zh-Hant")).toBe("gau1");
    expect(readingBucket(departingTone, "reading", "zh-Hant")).toBe("gau5");
  });

  it("requires one reading to satisfy both position and reading filters", () => {
    // The old table checked these conditions independently, so a point with
    // both forms passed the combined filter; the map did not.
    const combined = reading("見開二肴平", "gau5");
    expect([levelTone, departingTone].filter((r) => readingMatchesFilter(r, combined))).toEqual([]);
    expect(readingMatchesFilter(levelTone, reading("見開二肴平", "gau1"))).toBe(true);
    expect(readingMatchesFilter(departingTone, reading("見開二肴平", "gau1"))).toBe(false);
  });

  it("treats empty filters as inactive", () => {
    expect(hasReadingFilter(reading(null, null))).toBe(false);
    expect(hasReadingFilter(reading("見開二肴平", null))).toBe(true);
    expect(hasReadingFilter(reading(null, "gau1"))).toBe(true);
  });
});
