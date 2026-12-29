import { describe, expect, it } from "vitest";
import { buildCharExternalLinks } from "../../components/ExternalCharLinks";

describe("buildCharExternalLinks", () => {
  it("builds all 14 verified links with exact URL encoding for BMP characters", () => {
    const links = buildCharExternalLinks("發", "767c", "zh-Hant");
    expect(links).toHaveLength(14);
    const byId = Object.fromEntries(links.map((l) => [l.id, l]));
    const enc = "%E7%99%BC";

    expect(byId.atlas.href).toBe(`https://atlas.hakkacl.org/#char=${enc}`);
    expect(byId.syndict.href).toBe(`https://www.syndict.com/ci?q=${enc}`);
    expect(byId.moedict.href).toBe(`https://www.moedict.tw/:${enc}`);
    expect(byId["zdic-keyu"].href).toBe(`https://zdic.net/hans/${enc}/keyu`);
    expect(byId.zdic.href).toBe(`https://zdic.net/hans/${enc}`);
    expect(byId.ccamc.href).toBe(`http://www.ccamc.co/cjkv.php?cjkv=${enc}`);
    expect(byId["cuhk-mf"].href).toBe(
      `https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/search.php?word=${enc}`,
    );
    expect(byId["zi-tools"].href).toBe(`https://zi.tools/zi/${enc}`);
    expect(byId.wiktionary.href).toBe(`https://zh.wiktionary.org/wiki/${enc}`);
    expect(byId.unihan.href).toBe(
      "https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=767C",
    );
    expect(byId.unihan.title).toBe("Unihan U+767C");
    expect(byId.ytenx.href).toBe(
      `https://ytenx.org/zim?dzih=${enc}&dzyen=1&jtkb=1&jtkd=1&jtdt=1&jtgt=1`,
    );
    expect(byId.jyutdict.href).toBe(`https://jyutdict.org/detail?chara=${enc}`);
    expect(byId["jyut-net"].href).toBe(`https://jyut.net/query?q=${enc}`);
    expect(byId.jyutjyu.href).toBe(`https://jyutjyu.com/word/${enc}`);

    // Never use broken /zd/yy/ paths or mention restricted ministry wording.
    for (const link of links) {
      expect(link.href).not.toContain("/zd/yy/");
      expect(link.label).not.toMatch(/教育部|MOE/i);
      expect(link.title ?? "").not.toMatch(/教育部|MOE/i);
    }
  });

  it("encodes 我 and CJK Extension B character 𠊎 (U+2028E) properly", () => {
    const ngai = buildCharExternalLinks("𠊎", "2028E", "en");
    const encNgai = encodeURIComponent("𠊎");
    expect(ngai.find((l) => l.id === "atlas")?.href).toBe(
      `https://atlas.hakkacl.org/#char=${encNgai}`,
    );
    expect(ngai.find((l) => l.id === "unihan")?.href).toBe(
      "https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=2028E",
    );
    expect(ngai.find((l) => l.id === "jyutdict")?.href).toBe(
      `https://jyutdict.org/detail?chara=${encNgai}`,
    );

    const wo = buildCharExternalLinks("我", "6211", "zh-Hans");
    expect(wo.find((l) => l.id === "jyutdict")?.href).toBe(
      "https://jyutdict.org/detail?chara=%E6%88%91",
    );
    expect(wo.find((l) => l.id === "zdic-keyu")?.label).toBe("汉典・客语");
    expect(wo.find((l) => l.id === "ccamc")?.href.startsWith("http://")).toBe(true);
  });
});
