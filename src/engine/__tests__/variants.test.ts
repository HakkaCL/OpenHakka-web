import { describe, expect, it } from "vitest";
import { generateHakkaVariants } from "../variants";

describe("orthographic variants helper", () => {
  it("generates expected non-destructive Hakka orthographic candidates", () => {
    expect(generateHakkaVariants("竈下")).toContain("灶下");
    expect(generateHakkaVariants("鉢頭")).toContain("缽頭");
    expect(generateHakkaVariants("好死唔死")).toContain("好死毋死");
    expect(generateHakkaVariants("冇規冇矩")).toContain("無規無矩");

    const v = generateHakkaVariants("唔着");
    expect(v).toContain("毋著");
    expect(v).toContain("毋着");
    expect(v).toContain("唔著");
  });

  it("returns empty array for standard words with no mapped variant chars", () => {
    expect(generateHakkaVariants("發夢")).toEqual([]);
    expect(generateHakkaVariants("手指公")).toEqual([]);
  });
});
