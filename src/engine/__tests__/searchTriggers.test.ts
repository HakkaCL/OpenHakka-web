import { describe, expect, it } from "vitest";
import { getHeroAutoSearchDelay } from "../searchTriggers";

describe("getHeroAutoSearchDelay", () => {
  it("returns null for empty or whitespace-only strings", () => {
    expect(getHeroAutoSearchDelay("")).toBeNull();
    expect(getHeroAutoSearchDelay("   ")).toBeNull();
  });

  it("returns 0ms for a single Latin letter or digit so transition starts immediately", () => {
    expect(getHeroAutoSearchDelay("t")).toBe(0);
    expect(getHeroAutoSearchDelay("n")).toBe(0);
    expect(getHeroAutoSearchDelay("1")).toBe(0);
    expect(getHeroAutoSearchDelay(" a ")).toBe(0);
  });

  it("returns 0ms for 2 or more Latin or pinyin characters", () => {
    expect(getHeroAutoSearchDelay("th")).toBe(0);
    expect(getHeroAutoSearchDelay("ng")).toBe(0);
    expect(getHeroAutoSearchDelay("ngai2")).toBe(0);
    expect(getHeroAutoSearchDelay("thumb")).toBe(0);
  });

  it("returns 0ms for CJK characters including Extension B surrogate pairs", () => {
    expect(getHeroAutoSearchDelay("夢")).toBe(0);
    expect(getHeroAutoSearchDelay("發夢")).toBe(0);
    expect(getHeroAutoSearchDelay("𠊎")).toBe(0);
  });

  it("returns 0ms for mixed CJK and Latin input", () => {
    expect(getHeroAutoSearchDelay("𠊎2")).toBe(0);
  });
});
