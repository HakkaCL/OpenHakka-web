import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { AnnotatedChar } from "../annotator";
import { buildEpub3Bytes, exportAnnotatedSrt, parseSrt } from "../exporters";

const SAMPLE_TOKENS: AnnotatedChar[] = [
  { idx: 0, char: "𠊎", pron: "ngai2", candidates: ["ngai2"], source: "variant", isPolyphone: false },
  { idx: 1, char: "係", pron: "he5", candidates: ["he5"], source: "char", isPolyphone: false },
  { idx: 2, char: "\n", pron: null, candidates: [], source: "oov", isPolyphone: false },
  { idx: 3, char: "發", pron: "bod7", candidates: ["bod7", "fad7"], source: "word", isPolyphone: true },
  { idx: 4, char: "夢", pron: "mung5", candidates: ["mung5"], source: "word", isPolyphone: false },
];

describe("exporters", () => {
  it("parses and exports dual-line annotated SRT preserving timecodes", () => {
    const raw = `1\n00:00:01,000 --> 00:00:03,500\n𠊎係\n\n2\n00:00:04,000 --> 00:00:06,000\n發夢`;
    const cues = parseSrt(raw);
    expect(cues).toHaveLength(2);
    const out = exportAnnotatedSrt(
      cues,
      (ln) => (ln === "𠊎係" ? SAMPLE_TOKENS.slice(0, 2) : SAMPLE_TOKENS.slice(3, 5)),
      "hpp",
      "huiyang",
      false,
    );
    expect(out).toContain("00:00:01,000 --> 00:00:03,500\nngai2 he5\n𠊎係");
    expect(out).toContain("00:00:04,000 --> 00:00:06,000\nbod7 mung5\n發夢");
  });

  it("packages valid EPUB 3 archive with uncompressed mimetype first", () => {
    const bytes = buildEpub3Bytes("測試書", "標準惠陽", SAMPLE_TOKENS, "hpp", "huiyang", false);
    const files = unzipSync(bytes);
    expect(strFromU8(files.mimetype)).toBe("application/epub+zip");
    expect(strFromU8(files["META-INF/container.xml"])).toContain("OEBPS/content.opf");
    expect(strFromU8(files["OEBPS/content.opf"])).toContain("<dc:language>hak</dc:language>");
    expect(strFromU8(files["OEBPS/chapter.xhtml"])).toContain("<ruby>𠊎<rt>ngai2</rt></ruby>");

    // Verify first ZIP local header filename is `mimetype` with compression method 0 (STORE)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // PK\x03\x04
    expect(view.getUint16(8, true)).toBe(0); // STORE (uncompressed)
    const fnLen = view.getUint16(26, true);
    expect(strFromU8(bytes.slice(30, 30 + fnLen))).toBe("mimetype");
  });
});
