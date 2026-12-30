import { describe, expect, it } from "vitest";
import { splitCertGlossExample } from "../../components/HakkaCertVerbatimSection";

describe("splitCertGlossExample", () => {
  it("splits newline 例如： marker in 中高級 entries without mutating text", () => {
    const raw =
      "天生無法掌握發音而不會說話的人。\n例如：人喊你，愛應話，無會分人話著（覺著）係啞仔（啞眵）。";
    expect(splitCertGlossExample(raw)).toEqual({
      gloss: "天生無法掌握發音而不會說話的人。",
      example: "人喊你，愛應話，無會分人話著（覺著）係啞仔（啞眵）。",
    });
  });

  it("splits inline 例如： marker with ASCII colon", () => {
    expect(splitCertGlossExample("形容非常安靜。 例如: 屋下靜悄悄。")).toEqual({
      gloss: "形容非常安靜。",
      example: "屋下靜悄悄。",
    });
  });

  it("leaves 例「...」 and 如「...」 intact as verbatim gloss", () => {
    const s1 = "一直在發抖。例「痛到緊掣」、「嚇到緊顫」。";
    const s2 = "被毒蟲爬過而灼傷皮膚。\n如「分蟲仔蜒著」。";
    expect(splitCertGlossExample(s1)).toEqual({ gloss: s1, example: "" });
    expect(splitCertGlossExample(s2)).toEqual({ gloss: s2, example: "" });
  });

  it("returns plain gloss unchanged when no example marker is present", () => {
    const plain = "料理時火侯過猛；過分，超過限度。";
    expect(splitCertGlossExample(plain)).toEqual({ gloss: plain, example: "" });
  });
});
