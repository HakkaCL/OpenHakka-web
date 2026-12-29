import { describe, expect, it } from "vitest";
import { splitMoeDialectMarkers } from "../../components/MoeVerbatimSection";

describe("splitMoeDialectMarkers", () => {
  it("splits U+20E3 keycap markers in examples and alternate readings", () => {
    expect(splitMoeDialectMarkers("安\u20e3詔、讀作fad²⁴")).toEqual([
      { kind: "tag", value: "安" },
      { kind: "text", value: "詔、讀作fad²⁴" },
    ]);

    expect(splitMoeDialectMarkers("又讀南\u20e3lu⁵⁵iu²")).toEqual([
      { kind: "text", value: "又讀" },
      { kind: "tag", value: "南" },
      { kind: "text", value: "lu⁵⁵iu²" },
    ]);
  });

  it("splits U+20DE square markers and leaves plain text untouched", () => {
    expect(splitMoeDialectMarkers("四\u20debod²")).toEqual([
      { kind: "tag", value: "四" },
      { kind: "text", value: "bod²" },
    ]);

    expect(splitMoeDialectMarkers("當發。")).toEqual([{ kind: "text", value: "當發。" }]);
  });
});
