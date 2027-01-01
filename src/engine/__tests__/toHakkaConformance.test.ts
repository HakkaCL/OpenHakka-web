import { describe, expect, it } from "vitest";
import type { AnnotatorLexicon } from "../../types";
import { annotateText } from "../annotator";
import { exportInlinePlain } from "../exporters";
import { formatHppSyllable } from "../phonology";

interface G2PVectorCase {
  input: string;
  hakka: string;
  hakka_text: string;
  hakka_list: Array<[string, string | null]>;
  ipa_class: string;
  ipa_value: string;
  ipa_chao: string;
}

const fsSpec = "node:" + "fs";
const { readFileSync } = (await import(/* @vite-ignore */ fsSpec)) as {
  readFileSync: (url: URL, encoding: "utf8") => string;
};

const lex = JSON.parse(
  readFileSync(new URL("../../../public/data/annotator/huiyang.json", import.meta.url), "utf8"),
) as AnnotatorLexicon;
const vectors = JSON.parse(
  readFileSync(new URL("./fixtures/to_hakka_g2p_vectors.json", import.meta.url), "utf8"),
) as { cases: G2PVectorCase[] };

describe("to-hakka v0.2.1 runtime integration & conformance", () => {
  it("bundles the complete to-hakka v0.2.1 Huiyang runtime lexicon and clean simpTrad bridge", () => {
    expect(Object.keys(lex.chars).length).toBe(9608);
    expect(Object.keys(lex.words).length).toBe(28184);
    expect(Object.keys(lex.charTags).length).toBe(23);
    expect(Object.keys(lex.simpTrad).length).toBe(2327);
    expect(lex.simpTrad["松"]).toBeUndefined();
    expect(lex.simpTrad["系"]).toBeUndefined();
    expect(lex.simpTrad["只"]).toBeUndefined();
    expect(lex.simpTrad["面"]).toBeUndefined();

    const tagged = annotateText("値嫺", lex);
    expect(tagged.map((t) => t.source)).toEqual(["variant", "predicted"]);
    expect(tagged.map((t) => t.pron)).toEqual(["cid8", "han2"]);
  });

  it("matches all 81 official to-hakka spec/g2p_vectors.json cases", () => {
    expect(vectors.cases.length).toBe(81);
    for (const c of vectors.cases) {
      const toks = annotateText(c.input, lex);
      const prons = toks.map((t) => t.pron).filter((p): p is string => Boolean(p));

      expect(prons.join(" "), `hakka for ${c.input}`).toBe(c.hakka);
      expect(
        exportInlinePlain(toks, "hpp", "huiyang", false, lex.toneValues),
        `hakka_text for ${c.input}`,
      ).toBe(c.hakka_text);
      expect(
        toks.map((t) => [t.char, t.pron]),
        `hakka_list for ${c.input}`,
      ).toEqual(c.hakka_list);
      expect(
        prons
          .map((p) => formatHppSyllable(p, "ipa", "huiyang", false, lex.toneValues))
          .join(" "),
        `ipa_class for ${c.input}`,
      ).toBe(c.ipa_class);
      expect(
        prons
          .map((p) => formatHppSyllable(p, "ipa_value", "huiyang", false, lex.toneValues))
          .join(" "),
        `ipa_value for ${c.input}`,
      ).toBe(c.ipa_value);
      expect(
        prons
          .map((p) => formatHppSyllable(p, "ipa_chao", "huiyang", false, lex.toneValues))
          .join(" "),
        `ipa_chao for ${c.input}`,
      ).toBe(c.ipa_chao);
    }
  });

  it("disambiguates simplified polyphones accurately", () => {
    const cases: Array<[string, string]> = [
      ["头发", "teu2 fad7"],
      ["发展", "fad7 zien3"],
      ["干活", "gon5 fad8"],
      ["干净", "gon1 ciang5"],
      ["只鸡", "zag7 gai1"],
      ["松树", "cung2 su5"],
      ["轻松", "kiang1 sung1"],
      ["我系客家人", "ngo1 he5 hag7 ga1 ngin2"],
      ["系统", "hi5 tung3"],
      ["恢复", "foi1 fug8"],
      ["重复", "cung2 fug7"],
      ["关系", "gan1 he5"],
    ];
    for (const [text, expected] of cases) {
      const actual = annotateText(text, lex)
        .map((t) => t.pron)
        .filter(Boolean)
        .join(" ");
      expect(actual, text).toBe(expected);
    }
  });
});
