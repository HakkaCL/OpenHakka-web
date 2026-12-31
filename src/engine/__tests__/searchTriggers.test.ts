import { describe, expect, it } from "vitest";
import { getHeroAutoSearchDelay } from "../searchTriggers";

describe("getHeroAutoSearchDelay", () => {
  it("returns null for empty or whitespace-only strings", () => {
    expect(getHeroAutoSearchDelay("")).toBeNull();
    expect(getHeroAutoSearchDelay("   ")).toBeNull();
  });

  it("returns null for a single Latin letter or digit to avoid first-keystroke jump", () => {
    expect(getHeroAutoSearchDelay("t")).toBeNull();
    expect(getHeroAutoSearchDelay("n")).toBeNull();
    expect(getHeroAutoSearchDelay("1")).toBeNull();
    expect(getHeroAutoSearchDelay(" a ")).toBeNull();
  });

  it("returns 140ms for 2 or more Latin or pinyin characters", () => {
    expect(getHeroAutoSearchDelay("th")).toBe(140);
    expect(getHeroAutoSearchDelay("ng")).toBe(140);
    expect(getHeroAutoSearchDelay("ngai2")).toBe(140);
    expect(getHeroAutoSearchDelay("thumb")).toBe(140);
  });

  it("returns 90ms for CJK characters including Extension B surrogate pairs", () => {
    expect(getHeroAutoSearchDelay("夢")).toBe(90);
    expect(getHeroAutoSearchDelay("發夢")).toBe(90);
    expect(getHeroAutoSearchDelay("𠊎")).toBe(90);
  });

  it("returns 90ms for mixed CJK and Latin input", () => {
    expect(getHeroAutoSearchDelay("𠊎2")).toBe(90);
  });
});
