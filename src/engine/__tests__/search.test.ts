import { describe, expect, it } from "vitest";
import type { CharRecord, SearchRow } from "../../types";
import { runUnifiedSearch } from "../search";
import { SearchIndex } from "../searchIndex";

const SAMPLE_WORDS: SearchRow[] = [
  ["轉屋下", "转屋下", "zon3 vug7 ha1", "zon vug ha", 1 | 8, "A", "回到家中", "to return home; go home", "回家"],
  ["發夢", "发梦", "bod7 mung5", "bod mung", 1 | 2 | 4, "A", "睡覺時做夢", "to dream while sleeping", "做夢"],
  ["發燒", "发烧", "fad7 sau1", "fad sau", 1 | 2, "A", "體溫升高；與「發夢」bod7 分立。", "to have a fever", "發燒"],
  ["手指公", "手指公", "siu3 zi3 gung1", "siu zi gung", 0b111111111, "A", "大拇指", "thumb", "大拇指"],
  ["𠊎兜", "𠊎兜", "ngai2 deu1", "ngai deu", 1 | 64, "A", "我們", "we; us", "我們"],
  ["食飯", "食饭", "sid8 fan5", "sid fan", 1 | 8, "C", "", "to eat a meal", ""],
];

const SAMPLE_CHARS: Record<string, CharRecord> = {
  𠊎: {
    r: { huiyang: ["ngai2"] },
    g: "A",
    zh: "我",
    en: "I; me",
    provenance: {
      readings: { huiyang: "to_hakka" },
      zh: "openhakka_core_glossary",
      en: "openhakka_core_glossary",
    },
  },
  發: {
    r: { huiyang: ["fad7", "bod7"] },
    s: "发",
    g: "C",
    en: "to issue; send",
    provenance: { readings: { huiyang: "to_hakka" }, en: "wiktionary_en" },
  },
  发: { t: "發", provenance: {} },
};

const ST: Record<string, string> = { 发: "發", 转: "轉", 饭: "飯" };

describe("unified omnibox search", () => {
  it("matches exact Traditional and Simplified Hanzi", () => {
    const trad = runUnifiedSearch("發夢", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(trad[0].headword).toBe("發夢");
    const simp = runUnifiedSearch("发梦", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(simp[0].headword).toBe("發夢");
  });

  it("supports Mandarin-to-Hakka reverse lookup", () => {
    const res = runUnifiedSearch("回家", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res[0].headword).toBe("轉屋下");
    expect(res[0].match).toBe("mandarin");
  });

  it("supports English-to-Hakka reverse lookup", () => {
    const res = runUnifiedSearch("thumb", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res[0].headword).toBe("手指公");
    expect(res[0].match).toBe("english");
  });

  it("supports fuzzy pinyin lookup (n->l, -t->-d, f->v)", () => {
    const res = runUnifiedSearch("sit van", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res.some((r) => r.headword === "食飯" && r.match === "fuzzy")).toBe(true);
  });

  it("returns Ext-B char records", () => {
    const res = runUnifiedSearch("𠊎", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res[0].kind).toBe("char");
    expect(res[0].headword).toBe("𠊎");
  });

  it("carries every dialect reading for character results", () => {
    const res = runUnifiedSearch("發", SAMPLE_WORDS, null, SAMPLE_CHARS, ST, {
      type: "char",
    });
    const char = res.find((r) => r.kind === "char" && r.headword === "發");
    expect(char?.charReadings?.huiyang).toEqual(["fad7", "bod7"]);
    expect(char?.primaryHpp).toBe("fad7");
  });

  it("ignores quoted cross-references in Chinese gloss snippets", () => {
    const res = runUnifiedSearch("發夢", SAMPLE_WORDS, null, SAMPLE_CHARS, ST);
    expect(res.some((r) => r.headword === "發夢")).toBe(true);
    expect(res.some((r) => r.headword === "發燒")).toBe(false);
  });
});

describe("SearchIndex incremental indexing and helpers", () => {
  it("appends rows incrementally, deduplicates headwords, and honors filters", () => {
    const idx = new SearchIndex();
    idx.setCoreChars(SAMPLE_CHARS);
    idx.appendRows(SAMPLE_WORDS.slice(0, 3));
    expect(idx.search("thumb")).toEqual([]);

    // Append duplicate + new entries
    idx.appendRows([SAMPLE_WORDS[0], ...SAMPLE_WORDS.slice(3)]);
    const thumbHits = idx.search("thumb");
    expect(thumbHits.map((r) => r.headword)).toEqual(["手指公"]);

    const dedup = idx.search("轉屋下").filter((r) => r.headword === "轉屋下");
    expect(dedup.length).toBe(1);

    // Filter by dialect bit (bit 64 -> 𠊎兜, 手指公)
    const filtered = idx.search("ngai2", { dialectBit: 64 });
    expect(filtered[0].headword).toBe("𠊎兜");
    expect(idx.search("發夢", { dialectBit: 64, type: "word" })).toEqual([]);
  });

  it("keeps all readings in character sidebar previews", () => {
    const idx = new SearchIndex();
    idx.setCoreChars(SAMPLE_CHARS);
    const results = idx.search("發", { type: "char" });
    const sidebar = idx.computeSidebarChars("發", results, "huiyang");
    const preview = sidebar.find((c) => c.ch === "發");
    expect(preview?.hpps).toEqual(["fad7", "bod7"]);
    expect(preview?.hpp).toBe("fad7");
  });

  it("supports space-stripped pinyin, sidebar char previews, getChar, and Top-K limits", () => {
    const idx = new SearchIndex();
    idx.setCoreChars(SAMPLE_CHARS);
    idx.appendRows(SAMPLE_WORDS);

    const noSpace = idx.search("ngai2deu1");
    expect(noSpace[0].headword).toBe("𠊎兜");
    expect(noSpace[0].match).toBe("pinyin");

    const results = idx.search("发梦");
    const sidebar = idx.computeSidebarChars("发梦", results, "huiyang");
    expect(sidebar.some((c) => c.ch === "發")).toBe(true);
    expect(sidebar.some((c) => c.ch === "发")).toBe(true);
    expect(idx.getChar("𠊎")?.r?.huiyang).toEqual(["ngai2"]);
    expect(idx.getChar("不存在")).toBeNull();

    const limited = idx.search("發", { limit: 2 });
    expect(limited.length).toBe(2);
    expect(limited[0].score).toBeGreaterThanOrEqual(limited[1].score);

    const stats = idx.searchWithStats("發", { limit: 2 });
    expect(stats.results.length).toBe(2);
    expect(stats.totalMatches).toBeGreaterThan(2);
    expect(stats.capped).toBe(true);

    const uncapped = idx.searchWithStats("發", { limit: 20 });
    expect(uncapped.capped).toBe(false);
    expect(uncapped.totalMatches).toBe(uncapped.results.length);
  });

  it("decodes OHB1 binary shards identically to JSON rows", () => {
    const encoder = new TextEncoder();
    const rows: SearchRow[] = [
      ...SAMPLE_WORDS,
      ["無釋義", "", "mo2", "mo", 2, "U", "", "", ""],
    ];
    const n = rows.length;
    const fuzzyMap: Record<string, string> = {
      "sid fan": "sid van",
    };
    const colStrings: string[][] = Array.from({ length: 9 }, () => []);
    const dMasks = new Uint32Array(n);
    const metas = new Uint32Array(n);
    const gradeCode = (g: string) => (g === "A" ? 0 : g === "B" ? 1 : g === "C" ? 2 : 3);
    const gradeBonus = (g: string) => (g === "A" ? 180 : g === "B" ? 90 : g === "C" ? 35 : 0);
    const popcount = (x: number) => {
      let c = 0;
      let v = x >>> 0;
      while (v) {
        c += v & 1;
        v >>>= 1;
      }
      return c;
    };

    for (let i = 0; i < n; i += 1) {
      const [hw, simp, hpp, tone, dm, g, zh, en, md] = rows[i];
      const fk = fuzzyMap[tone] ?? tone;
      const zc = zh.replace(/「[^」]*」/g, "");
      const dc = popcount(dm);
      const len = [...hw].length;
      const bonus = gradeBonus(g) + Math.min(100, dc * 12);
      dMasks[i] = dm >>> 0;
      metas[i] = (gradeCode(g) & 3) | ((dc & 0x3f) << 2) | ((len & 0xff) << 8) | ((bonus & 0xffff) << 16);
      colStrings[0].push(hw);
      colStrings[1].push(simp);
      colStrings[2].push(hpp);
      colStrings[3].push(tone);
      colStrings[4].push(fk === tone ? "" : fk);
      colStrings[5].push(zh);
      colStrings[6].push(zc === zh ? "" : zc);
      colStrings[7].push(en);
      colStrings[8].push(md);
    }

    const colBytes = colStrings.map((arr) =>
      arr.every((s) => s === "") ? new Uint8Array(0) : encoder.encode(arr.join("\0")),
    );
    const totalBytes = 44 + n * 8 + colBytes.reduce((acc, b) => acc + b.length, 0);
    const out = new Uint8Array(totalBytes);
    const header = new Uint32Array(out.buffer, 0, 11);
    header[0] = 0x3142484f;
    header[1] = n;
    for (let c = 0; c < 9; c += 1) header[2 + c] = colBytes[c].length;
    out.set(new Uint8Array(dMasks.buffer), 44);
    out.set(new Uint8Array(metas.buffer), 44 + n * 4);
    let off = 44 + n * 8;
    for (let c = 0; c < 9; c += 1) {
      out.set(colBytes[c], off);
      off += colBytes[c].length;
    }

    const jsonIdx = new SearchIndex();
    jsonIdx.setCoreChars(SAMPLE_CHARS);
    jsonIdx.appendRows(rows);

    const binIdx = new SearchIndex();
    binIdx.setCoreChars(SAMPLE_CHARS);
    expect(binIdx.appendBinary(out.buffer)).toBe(n);

    for (const q of ["發夢", "发梦", "回家", "thumb", "sit van", "ngai2deu1", "𠊎", "mo2"]) {
      expect(binIdx.search(q)).toEqual(jsonIdx.search(q));
    }
  });

  it("matches alternate dialect readings, displays matched reading, and searches char pinyin", () => {
    const multiRows: SearchRow[] = [
      ...SAMPLE_WORDS,
      [
        "頭擺",
        "头摆",
        "tiu2 bai3",
        "tiu bai",
        (1 << 4) | (1 << 6) | (1 << 7) | (1 << 8) | (1 << 9),
        "B",
        "第一次、初次",
        "last time",
        "第一次|上次",
        "teu2 bai3|tio2 bai3",
      ],
    ];
    const multiChars: Record<string, CharRecord> = {
      ...SAMPLE_CHARS,
      頭: {
        r: { huiyang: ["teu2"], "shenzhen-baoan": ["tiu2"], xingning: ["tio2"] },
        s: "头",
        g: "B",
        zh: "腦袋",
        en: "head",
        provenance: {
          readings: {
            huiyang: "to_hakka",
            "shenzhen-baoan": "hakkacl_char_tables",
            xingning: "hakkacl_char_tables",
          },
          zh: "wiktionary_zh",
          en: "wiktionary_en",
        },
      },
    };

    const idx = new SearchIndex();
    idx.setCoreChars(multiChars);
    idx.appendRows(multiRows);

    const teuHit = idx.search("teu bai");
    expect(teuHit[0].headword).toBe("頭擺");
    expect(teuHit[0].primaryHpp).toBe("teu2 bai3");
    expect(teuHit[0].match).toBe("pinyin");

    expect(idx.search("teu2 bai3")[0].headword).toBe("頭擺");
    expect(idx.search("teubai")[0].primaryHpp).toBe("teu2 bai3");
    expect(idx.search("tio bai")[0].primaryHpp).toBe("tio2 bai3");
    expect(idx.search("tiu bai")[0].primaryHpp).toBe("tiu2 bai3");

    // Single-character multi-dialect pinyin search honors dialectBit
    const charHits = idx.search("teu2", { type: "char" });
    expect(charHits.some((r) => r.headword === "頭" && r.primaryHpp === "teu2")).toBe(true);
    expect(idx.search("tio2", { type: "char" }).some((r) => r.headword === "頭")).toBe(true);
    expect(idx.search("teu2", { type: "char", dialectBit: 1 << 8 }).some((r) => r.headword === "頭")).toBe(false);
    expect(idx.search("tio2", { type: "char", dialectBit: 1 << 8 }).some((r) => r.headword === "頭")).toBe(true);

    // Short Hanzi character search honors dialectBit and gradeFilter
    expect(idx.search("頭", { type: "char", dialectBit: 1 << 0 }).some((r) => r.headword === "頭")).toBe(true);
    expect(idx.search("頭", { type: "char", dialectBit: 1 << 10 })).toEqual([]);
    expect(idx.search("頭", { type: "char", grade: "B" }).some((r) => r.headword === "頭")).toBe(true);
    expect(idx.search("頭", { type: "char", grade: "A" })).toEqual([]);

    // OHB2 encode/decode exact parity with appendRows including altHppPipe column
    const encoder = new TextEncoder();
    const n = multiRows.length;
    const colStrings: string[][] = Array.from({ length: 10 }, () => []);
    const dMasks = new Uint32Array(n);
    const metas = new Uint32Array(n);
    const gradeCode = (g: string) => (g === "A" ? 0 : g === "B" ? 1 : g === "C" ? 2 : 3);
    const gradeBonus = (g: string) => (g === "A" ? 180 : g === "B" ? 90 : g === "C" ? 35 : 0);
    const popcount = (x: number) => {
      let c = 0;
      let v = x >>> 0;
      while (v) {
        c += v & 1;
        v >>>= 1;
      }
      return c;
    };
    const fuzzyMap: Record<string, string> = { "sid fan": "sid van" };

    for (let i = 0; i < n; i += 1) {
      const [hw, simp, hpp, tone, dm, g, zh, en, md, alt = ""] = multiRows[i];
      const fk = fuzzyMap[tone] ?? tone;
      const zc = zh.replace(/「[^」]*」/g, "");
      const dc = popcount(dm);
      const len = [...hw].length;
      const bonus = gradeBonus(g) + Math.min(100, dc * 12);
      dMasks[i] = dm >>> 0;
      metas[i] = (gradeCode(g) & 3) | ((dc & 0x3f) << 2) | ((len & 0xff) << 8) | ((bonus & 0xffff) << 16);
      colStrings[0].push(hw);
      colStrings[1].push(simp);
      colStrings[2].push(hpp);
      colStrings[3].push(tone);
      colStrings[4].push(fk === tone ? "" : fk);
      colStrings[5].push(zh);
      colStrings[6].push(zc === zh ? "" : zc);
      colStrings[7].push(en);
      colStrings[8].push(md);
      colStrings[9].push(alt);
    }

    const colBytes = colStrings.map((arr) =>
      arr.every((s) => s === "") ? new Uint8Array(0) : encoder.encode(arr.join("\0")),
    );
    const totalBytes = 48 + n * 8 + colBytes.reduce((acc, b) => acc + b.length, 0);
    const out = new Uint8Array(totalBytes);
    const header = new Uint32Array(out.buffer, 0, 12);
    header[0] = 0x3242484f;
    header[1] = n;
    for (let c = 0; c < 10; c += 1) header[2 + c] = colBytes[c].length;
    out.set(new Uint8Array(dMasks.buffer), 48);
    out.set(new Uint8Array(metas.buffer), 48 + n * 4);
    let off = 48 + n * 8;
    for (let c = 0; c < 10; c += 1) {
      out.set(colBytes[c], off);
      off += colBytes[c].length;
    }

    const binIdx = new SearchIndex();
    binIdx.setCoreChars(multiChars);
    expect(binIdx.appendBinary(out.buffer)).toBe(n);

    for (const q of ["teu bai", "teu2 bai3", "teubai", "tio bai", "tiu bai", "teu2", "tio2", "sit van"]) {
      expect(binIdx.search(q)).toEqual(idx.search(q));
    }
  });

  it("computes batch char readings and exact dialect homophones in memory", () => {
    const homChars: Record<string, CharRecord> = {
      發: {
        r: { huiyang: ["fad7", "bod7"], meixian: ["bod7"] },
        g: "C",
        cw: ["發夢", "發燒"],
        provenance: {
          readings: { huiyang: "to_hakka", meixian: "hakkacl_char_tables" },
        },
      },
      髮: { r: { huiyang: ["fad7"] }, g: "B", cw: ["頭那毛"], provenance: { readings: { huiyang: "to_hakka" } } },
      闊: { r: { huiyang: ["fad7"] }, g: "C", provenance: { readings: { huiyang: "to_hakka" } } },
      沷: { r: { huiyang: ["fad7"] }, g: "C", provenance: { readings: { huiyang: "to_hakka" } } },
      𠊎: { r: { huiyang: ["ngai2"] }, g: "A", cw: ["𠊎兜"], provenance: { readings: { huiyang: "to_hakka" } } },
      崖: { r: { huiyang: ["ngai2"] }, g: "B", provenance: { readings: { huiyang: "to_hakka" } } },
      厓: { r: { huiyang: ["ngai2"] }, g: "C", provenance: { readings: { huiyang: "to_hakka" } } },
    };

    const idx = new SearchIndex();
    idx.setCoreChars(homChars);

    expect(idx.getCharReadings(["發", "𠊎", "無"], "huiyang")).toEqual({
      發: ["fad7", "bod7"],
      𠊎: ["ngai2"],
    });
    expect(idx.getCharReadings(["髮"], "meixian")).toEqual({
      髮: ["fad7"],
    });

    const homs = idx.getHomophones("huiyang", ["fad7", "bod7"], "發", 10);
    expect(homs.fad7).toEqual(["髮", "沷", "闊"]);
    expect(homs.bod7).toBeUndefined();

    const ngaiHoms = idx.getHomophones("huiyang", ["ngai2"], "𠊎", 10);
    expect(ngaiHoms.ngai2).toEqual(["崖", "厓"]);
  });
});
