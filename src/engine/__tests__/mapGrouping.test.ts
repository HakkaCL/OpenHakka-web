import { describe, expect, it } from "vitest";
import {
  classifyFormBucket,
  extractCodaBucket,
  extractInitialBucket,
  extractToneBucket,
} from "../mapGrouping";

describe("mapGrouping dialectological buckets", () => {
  it("separates aspirated and unaspirated onsets strictly", () => {
    expect(extractInitialBucket("pa1")).toBe("p");
    expect(extractInitialBucket("pʰa1")).toBe("pʰ");
    expect(extractInitialBucket("ta1")).toBe("t");
    expect(extractInitialBucket("tʰa1")).toBe("tʰ");
    expect(extractInitialBucket("ka1")).toBe("k");
    expect(extractInitialBucket("kʰa1")).toBe("kʰ");
    expect(extractInitialBucket("tsa1")).toBe("ts");
    expect(extractInitialBucket("tsʰa1")).toBe("tsʰ");
    expect(extractInitialBucket("tʃa1")).toBe("tʃ");
    expect(extractInitialBucket("tʃʰa1")).toBe("tʃʰ");
    expect(extractInitialBucket("fa1")).toBe("f");
    expect(extractInitialBucket("ɸa1")).toBe("ɸ");
    expect(extractInitialBucket("ŋai2")).toBe("ŋ");
    expect(extractInitialBucket("ȵit7")).toBe("ȵ");
    expect(extractInitialBucket("ɲit7")).toBe("ȵ");
    expect(extractInitialBucket("nit7")).toBe("n");
    expect(extractInitialBucket("ie3")).toBe("∅");
  });

  it("classifies checked, nasal, nasalized, and open codas accurately", () => {
    expect(extractCodaBucket("fat7")).toBe("-t");
    expect(extractCodaBucket("fat\u031a¹")).toBe("-t");
    expect(extractCodaBucket("kap7")).toBe("-p");
    expect(extractCodaBucket("hak7")).toBe("-k");
    expect(extractCodaBucket("tɕiʔ7")).toBe("-ʔ");
    expect(extractCodaBucket("kɔŋ1")).toBe("-ŋ");
    expect(extractCodaBucket("kɔn1")).toBe("-n");
    expect(extractCodaBucket("kɔm1")).toBe("-m");
    expect(extractCodaBucket("tia\u03031")).toBe("-Ṽ");
    expect(extractCodaBucket("fa2")).toBe("∅");
  });

  it("extracts readable tone-class buckets from raw CLDF forms", () => {
    expect(extractToneBucket("fat7", "zh-Hant")).toBe("7 陰入");
    expect(extractToneBucket("bue2", "zh-Hant")).toBe("2 陽平");
    expect(extractToneBucket("bue2", "zh-Hans")).toBe("2 阳平");
    expect(extractToneBucket("ie6", "en")).toBe("6 Yang Qu");
    expect(classifyFormBucket("fat7", "fat", "coda", "zh-Hant")).toBe("-t");
    expect(classifyFormBucket("fat7", "fat", "tone", "zh-Hant")).toBe("7 陰入");
    expect(classifyFormBucket("fat7", "fat", "initial", "zh-Hant")).toBe("f");
    expect(
      classifyFormBucket("fat7", "fat", "reading", "zh-Hant", "fad7"),
    ).toBe("fad7");
  });
});
