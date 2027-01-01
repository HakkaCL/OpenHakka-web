import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import type { AnnotatedChar } from "../annotator";
import { buildEpub3Bytes, exportAnnotatedSrt, exportStandaloneHtml, parseSrt } from "../exporters";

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

    // Verify exact code-point lineOffsets allow per-occurrence overrides on SRT export
    const offsets: number[] = [];
    exportAnnotatedSrt(
      cues,
      (ln, offset) => {
        offsets.push(offset);
        return ln === "𠊎係" ? SAMPLE_TOKENS.slice(0, 2) : SAMPLE_TOKENS.slice(3, 5);
      },
      "hpp",
      "huiyang",
      false,
    );
    expect(Array.from(raw).slice(offsets[0], offsets[0] + 2).join("")).toBe("𠊎係");
    expect(Array.from(raw).slice(offsets[1], offsets[1] + 2).join("")).toBe("發夢");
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

  it("localizes lang and TOC heading for zh-Hans and en exports", () => {
    const htmlHans = exportStandaloneHtml("测试", "标准惠阳", SAMPLE_TOKENS, "hpp", "huiyang", false, undefined, "zh-Hans");
    expect(htmlHans).toContain('<html lang="zh-Hans">');
    const htmlEn = exportStandaloneHtml("Test", "Huiyang", SAMPLE_TOKENS, "hpp", "huiyang", false, undefined, "en");
    expect(htmlEn).toContain('<html lang="en">');
    expect(htmlEn).toContain("OpenHakka Dictionary");
    expect(htmlEn).not.toContain("OpenHakka Open Dictionary");

    const epubHans = unzipSync(
      buildEpub3Bytes("测试", "标准惠阳", SAMPLE_TOKENS, "hpp", "huiyang", false, undefined, "zh-Hans"),
    );
    expect(strFromU8(epubHans["OEBPS/nav.xhtml"])).toContain('lang="zh-Hans"');
    expect(strFromU8(epubHans["OEBPS/nav.xhtml"])).toContain("<h1>目录</h1>");
    expect(strFromU8(epubHans["OEBPS/chapter.xhtml"])).toContain('lang="zh-Hans"');

    const epubEn = unzipSync(
      buildEpub3Bytes("Test", "Huiyang", SAMPLE_TOKENS, "hpp", "huiyang", false, undefined, "en"),
    );
    expect(strFromU8(epubEn["OEBPS/nav.xhtml"])).toContain('lang="en"');
    expect(strFromU8(epubEn["OEBPS/nav.xhtml"])).toContain("<h1>Contents</h1>");
    expect(strFromU8(epubEn["OEBPS/content.opf"])).toContain("OpenHakka Dictionary");
    expect(strFromU8(epubEn["OEBPS/content.opf"])).not.toContain("OpenHakka Open Dictionary");
  });
});
