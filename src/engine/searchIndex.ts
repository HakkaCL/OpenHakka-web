import type { CharRecord, QualityGrade, SearchRow } from "../types";
import { fuzzyPinyinKey, stripTone } from "./phonology";

export type MatchKind = "exact" | "prefix" | "contains" | "mandarin" | "english" | "pinyin" | "fuzzy";

export interface SearchResultItem {
  kind: "word" | "char";
  headword: string;
  simp: string;
  primaryHpp: string;
  /** All readings per dialect for character results (not set for words). */
  charReadings?: Record<string, string[]>;
  /** Guangyun position aligned to each character reading, parallel to charReadings */
  charReadingMc?: Record<string, string[]>;
  dialectMask: number;
  dialectCount: number;
  grade: QualityGrade;
  zhSnippet: string;
  enSnippet: string;
  match: MatchKind;
  score: number;
}

export interface SearchFilters {
  dialectBit?: number | null;
  grade?: QualityGrade | "ALL";
  type?: "all" | "word" | "char";
  limit?: number;
}

export interface SidebarCharPreview {
  ch: string;
  hpp: string;
  hpps?: string[];
  hppMc?: string[];
  mc?: string;
  zh?: string;
  en?: string;
  grade?: QualityGrade;
}

interface AltPronEntry {
  raw: string;
  low: string;
  noSpace: string;
  toneless: string;
  tonelessNoSpace: string;
  fuzzy: string;
}

interface CharPyHit {
  ch: string;
  hpp: string;
  dMask: number;
}

interface HeapItem {
  score: number;
  len: number;
  headword: string;
  docId: number; // -1 for char results
  match: MatchKind;
  matchedHpp?: string;
  charItem?: SearchResultItem;
}

const HAN_TEST = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]/u;
const LATIN_TEST = /^[a-zA-Z0-9\s'"*\-]+$/;
const QUOTE_RE = /「[^」]*」/g;
const EN_WORD_RE = /[a-z0-9]+/g;
const WS_RE = /\s+/g;
const OHB1_MAGIC = 0x3142484f;
const OHB2_MAGIC = 0x3242484f;
const GRADE_CODES: QualityGrade[] = ["A", "B", "C", "U"];
const TEXT_DECODER = new TextDecoder();

// Matches CORE_DIALECTS bit ordering in scripts/build_dict_data.py
const DIALECT_SLUG_BIT: Record<string, number> = {
  huiyang: 1 << 0,
  "huiyang-1987": 1 << 1,
  "huiyang-danshui": 1 << 2,
  "hongkong-newterritories": 1 << 3,
  "shenzhen-baoan": 1 << 4,
  "huidong-daling": 1 << 5,
  meixian: 1 << 6,
  "dabu-baihou": 1 << 7,
  xingning: 1 << 8,
  wuhua: 1 << 9,
  changting: 1 << 10,
};

function parseAltProns(altPipe: string): AltPronEntry[] | null {
  if (!altPipe) return null;
  const parts = altPipe.split("|");
  const out: AltPronEntry[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const raw = parts[i].trim();
    if (!raw) continue;
    const low = raw.toLowerCase();
    const toneless = low
      .split(WS_RE)
      .map((t) => stripTone(t))
      .join(" ");
    out.push({
      raw,
      low,
      noSpace: low.replace(WS_RE, ""),
      toneless,
      tonelessNoSpace: toneless.replace(WS_RE, ""),
      fuzzy: fuzzyPinyinKey(toneless),
    });
  }
  return out.length > 0 ? out : null;
}

function popcount(n: number): number {
  let c = 0;
  let x = n >>> 0;
  while (x) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
}

function gradeBonus(g: QualityGrade): number {
  if (g === "A") return 180;
  if (g === "B") return 90;
  if (g === "C") return 35;
  return 0;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function addPosting(map: Map<string, number[]>, key: string, id: number): void {
  const list = map.get(key);
  if (!list) {
    map.set(key, [id]);
  } else if (list[list.length - 1] !== id) {
    list.push(id);
  }
}

function intersectSorted(lists: number[][]): number[] {
  if (lists.length === 0) return [];
  if (lists.length === 1) return lists[0];
  lists.sort((a, b) => a.length - b.length);
  let cur = lists[0];
  for (let k = 1; k < lists.length && cur.length > 0; k += 1) {
    const next = lists[k];
    const out: number[] = [];
    let i = 0;
    let j = 0;
    while (i < cur.length && j < next.length) {
      const a = cur[i];
      const b = next[j];
      if (a === b) {
        out.push(a);
        i += 1;
        j += 1;
      } else if (a < b) {
        i += 1;
      } else {
        j += 1;
      }
    }
    cur = out;
  }
  return cur;
}

function isBetter(a: HeapItem, b: HeapItem): boolean {
  if (a.score !== b.score) return a.score > b.score;
  if (a.len !== b.len) return a.len < b.len;
  return a.headword.localeCompare(b.headword) < 0;
}

/**
 * Min-heap of size <= limit where heap[0] is the worst element in the current Top-K.
 */
function pushTopK(heap: HeapItem[], item: HeapItem, limit: number): void {
  if (limit <= 0) return;
  if (heap.length < limit) {
    heap.push(item);
    let idx = heap.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (isBetter(heap[idx], heap[parent])) break;
      const tmp = heap[idx];
      heap[idx] = heap[parent];
      heap[parent] = tmp;
      idx = parent;
    }
    return;
  }
  if (!isBetter(item, heap[0])) return;
  heap[0] = item;
  let idx = 0;
  const n = heap.length;
  for (;;) {
    const left = idx * 2 + 1;
    const right = left + 1;
    let worst = idx;
    if (left < n && isBetter(heap[worst], heap[left])) worst = left;
    if (right < n && isBetter(heap[worst], heap[right])) worst = right;
    if (worst === idx) break;
    const tmp = heap[idx];
    heap[idx] = heap[worst];
    heap[worst] = tmp;
    idx = worst;
  }
}

export class SearchIndex {
  private rows: SearchRow[] = [];
  private seenHeadwords = new Set<string>();

  private hppLow: string[] = [];
  private hppNoSpace: string[] = [];
  private tonelessNoSpace: string[] = [];
  private fuzzyKey: string[] = [];
  private altProns: Array<AltPronEntry[] | null> = [];
  private zhClean: string[] = [];
  private enLow: string[] = [];
  private mdPadded: string[] = [];
  private dCount: number[] = [];
  private baseBonus: number[] = [];
  private hwLen: number[] = [];

  private hanCharIdx = new Map<string, number[]>();
  private pyP1 = new Map<string, number[]>();
  private pyP2 = new Map<string, number[]>();
  private pyP3 = new Map<string, number[]>();
  private fuzzyExact = new Map<string, number[]>();
  private fuzzyP3 = new Map<string, number[]>();
  private enWordIdx = new Map<string, number[]>();
  private enTriIdx = new Map<string, number[]>();

  private charPyExact = new Map<string, CharPyHit[]>();
  private charPyToneless = new Map<string, CharPyHit[]>();
  private charPyFuzzy = new Map<string, CharPyHit[]>();

  private visited = new Uint32Array(0);
  private visitStamp = 0;

  private coreChars: Record<string, CharRecord> = {};
  private simpTrad: Record<string, string> = {};

  private indexRow(
    id: number,
    hw: string,
    simp: string,
    hppLow: string,
    hppNS: string,
    toneless: string,
    tonelessNS: string,
    fk: string,
    alts: AltPronEntry[] | null,
    zhClean: string,
    enLow: string,
    mdPipe: string,
  ): void {
    // Index Hanzi codepoints across hw, simp, mdPipe, zhClean (codePointAt handles Ext-B pairs!)
    for (const src of [hw, simp, mdPipe, zhClean]) {
      if (!src) continue;
      for (const ch of src) {
        if ((ch.codePointAt(0) ?? 0) >= 0x3400) {
          addPosting(this.hanCharIdx, ch, id);
        }
      }
    }

    const indexPyVariant = (p: string) => {
      if (!p) return;
      addPosting(this.pyP1, p.slice(0, 1), id);
      if (p.length >= 2) addPosting(this.pyP2, p.slice(0, 2), id);
      if (p.length >= 3) addPosting(this.pyP3, p.slice(0, 3), id);
    };
    const indexFuzzyVariant = (f: string) => {
      if (f.length === 2) addPosting(this.fuzzyExact, f, id);
      if (f.length >= 3) addPosting(this.fuzzyP3, f.slice(0, 3), id);
    };

    indexPyVariant(toneless);
    indexPyVariant(tonelessNS);
    indexPyVariant(hppLow);
    indexPyVariant(hppNS);
    indexFuzzyVariant(fk);

    if (alts) {
      for (let a = 0; a < alts.length; a += 1) {
        const alt = alts[a];
        indexPyVariant(alt.toneless);
        indexPyVariant(alt.tonelessNoSpace);
        indexPyVariant(alt.low);
        indexPyVariant(alt.noSpace);
        indexFuzzyVariant(alt.fuzzy);
      }
    }

    if (enLow) {
      const words = enLow.match(EN_WORD_RE);
      if (words) {
        for (let w = 0; w < words.length; w += 1) {
          if (words[w].length <= 2) {
            addPosting(this.enWordIdx, words[w], id);
          }
        }
      }
      const maxPos = enLow.length - 3;
      for (let p = 0; p <= maxPos; p += 1) {
        addPosting(this.enTriIdx, enLow.slice(p, p + 3), id);
      }
    }
  }

  appendRows(incoming: SearchRow[]): void {
    if (!incoming || incoming.length === 0) return;
    for (let r = 0; r < incoming.length; r += 1) {
      const row = incoming[r];
      const hw = row[0];
      if (this.seenHeadwords.has(hw)) continue;
      this.seenHeadwords.add(hw);

      const id = this.rows.length;
      this.rows.push(row);

      const [, simp, primaryHpp, toneless, dMask, grade, zhSnip, enSnip, mdPipe] = row;
      const altPipe = row[9] ?? "";
      const hppLow = primaryHpp.toLowerCase();
      const hppNS = hppLow.replace(WS_RE, "");
      const tonelessNS = toneless.replace(WS_RE, "");
      const fk = fuzzyPinyinKey(toneless);
      const alts = parseAltProns(altPipe);
      const zhClean = zhSnip ? zhSnip.replace(QUOTE_RE, "") : "";
      const enLow = enSnip ? enSnip.toLowerCase() : "";
      const dc = popcount(dMask);

      this.hppLow.push(hppLow);
      this.hppNoSpace.push(hppNS);
      this.tonelessNoSpace.push(tonelessNS);
      this.fuzzyKey.push(fk);
      this.altProns.push(alts);
      this.zhClean.push(zhClean);
      this.enLow.push(enLow);
      this.mdPadded.push(mdPipe ? `|${mdPipe}|` : "");
      this.dCount.push(dc);
      this.baseBonus.push(gradeBonus(grade) + Math.min(100, dc * 12));
      this.hwLen.push([...hw].length);

      this.indexRow(id, hw, simp, hppLow, hppNS, toneless, tonelessNS, fk, alts, zhClean, enLow, mdPipe);
    }

    this.visited = new Uint32Array(this.rows.length);
    this.visitStamp = 0;
  }

  appendBinary(buffer: ArrayBuffer): number {
    if (buffer.byteLength < 44) {
      throw new Error("Invalid OHB binary search shard: truncated header");
    }
    const magicView = new Uint32Array(buffer, 0, 2);
    const magic = magicView[0];
    const isV2 = magic === OHB2_MAGIC;
    if (!isV2 && magic !== OHB1_MAGIC) {
      throw new Error("Invalid OHB binary search shard: bad magic");
    }
    const colCount = isV2 ? 10 : 9;
    const headerBytes = (2 + colCount) * 4;
    if (buffer.byteLength < headerBytes) {
      throw new Error("Invalid OHB binary search shard: truncated header");
    }
    const header = new Uint32Array(buffer, 0, 2 + colCount);
    const n = header[1];
    if (n === 0) return 0;

    let off = headerBytes;
    const dMaskView = new Uint32Array(buffer, off, n);
    off += n * 4;
    const metaView = new Uint32Array(buffer, off, n);
    off += n * 4;

    const cols: Array<string[] | null> = new Array(colCount);
    for (let c = 0; c < colCount; c += 1) {
      const len = header[2 + c];
      if (len === 0) {
        cols[c] = null;
      } else {
        cols[c] = TEXT_DECODER.decode(new Uint8Array(buffer, off, len)).split("\0");
        off += len;
      }
    }

    const hwCol = cols[0];
    const simpCol = cols[1];
    const hppCol = cols[2];
    const toneCol = cols[3];
    const fkDiffCol = cols[4];
    const zhCol = cols[5];
    const zcDiffCol = cols[6];
    const enCol = cols[7];
    const mdCol = cols[8];
    const altCol = isV2 ? cols[9] : null;

    let added = 0;
    for (let r = 0; r < n; r += 1) {
      const hw = hwCol ? hwCol[r] : "";
      if (this.seenHeadwords.has(hw)) continue;
      this.seenHeadwords.add(hw);

      const simp = simpCol ? simpCol[r] : "";
      const primaryHpp = hppCol ? hppCol[r] : "";
      const toneless = toneCol ? toneCol[r] : "";
      const fkDiff = fkDiffCol ? fkDiffCol[r] : "";
      const zhSnip = zhCol ? zhCol[r] : "";
      const zcDiff = zcDiffCol ? zcDiffCol[r] : "";
      const enSnip = enCol ? enCol[r] : "";
      const mdPipe = mdCol ? mdCol[r] : "";
      const altPipe = altCol ? altCol[r] : "";

      const dMask = dMaskView[r];
      const meta = metaView[r];
      const grade = GRADE_CODES[meta & 0x3] ?? "U";
      const dc = (meta >>> 2) & 0x3f;
      const hwLen = (meta >>> 8) & 0xff;
      const baseBonus = (meta >>> 16) & 0xffff;

      const id = this.rows.length;
      const rowTuple: SearchRow = altPipe
        ? [hw, simp, primaryHpp, toneless, dMask, grade, zhSnip, enSnip, mdPipe, altPipe]
        : [hw, simp, primaryHpp, toneless, dMask, grade, zhSnip, enSnip, mdPipe];
      this.rows.push(rowTuple);

      const hppLow = primaryHpp.toLowerCase();
      const hppNS = hppLow.replace(WS_RE, "");
      const tonelessNS = toneless.replace(WS_RE, "");
      const fk = fkDiff || toneless;
      const alts = parseAltProns(altPipe);
      const zhClean = zcDiff || zhSnip;
      const enLow = enSnip ? enSnip.toLowerCase() : "";

      this.hppLow.push(hppLow);
      this.hppNoSpace.push(hppNS);
      this.tonelessNoSpace.push(tonelessNS);
      this.fuzzyKey.push(fk);
      this.altProns.push(alts);
      this.zhClean.push(zhClean);
      this.enLow.push(enLow);
      this.mdPadded.push(mdPipe ? `|${mdPipe}|` : "");
      this.dCount.push(dc);
      this.baseBonus.push(baseBonus);
      this.hwLen.push(hwLen);

      this.indexRow(id, hw, simp, hppLow, hppNS, toneless, tonelessNS, fk, alts, zhClean, enLow, mdPipe);
      added += 1;
    }

    this.visited = new Uint32Array(this.rows.length);
    this.visitStamp = 0;
    return added;
  }

  setCoreChars(coreChars: Record<string, CharRecord>, externalSimpTrad?: Record<string, string>): void {
    this.coreChars = coreChars;
    this.charPyExact.clear();
    this.charPyToneless.clear();
    this.charPyFuzzy.clear();

    const addCharHit = (map: Map<string, CharPyHit[]>, key: string, hit: CharPyHit) => {
      if (!key) return;
      const list = map.get(key);
      if (!list) map.set(key, [hit]);
      else list.push(hit);
    };

    const map: Record<string, string> = {};
    for (const [ch, rec] of Object.entries(coreChars)) {
      if (!externalSimpTrad) {
        if (rec.t && rec.t !== ch) map[ch] = rec.t;
        if (rec.s && rec.s !== ch && !map[rec.s]) map[rec.s] = ch;
      }
      if (!rec.r) continue;
      const readingMasks = new Map<string, number>();
      for (const [slug, rlist] of Object.entries(rec.r)) {
        const bit = DIALECT_SLUG_BIT[slug] ?? 0;
        for (let i = 0; i < rlist.length; i += 1) {
          const hpp = rlist[i]?.trim();
          if (!hpp) continue;
          readingMasks.set(hpp, (readingMasks.get(hpp) ?? 0) | bit);
        }
      }
      for (const [hpp, dMask] of readingMasks.entries()) {
        const hit: CharPyHit = { ch, hpp, dMask };
        const low = hpp.toLowerCase();
        const toneless = stripTone(low);
        const fk = fuzzyPinyinKey(toneless);
        addCharHit(this.charPyExact, low, hit);
        if (toneless) addCharHit(this.charPyToneless, toneless, hit);
        if (fk.length >= 2) addCharHit(this.charPyFuzzy, fk, hit);
      }
    }
    this.simpTrad = externalSimpTrad ?? map;
  }

  getChar(ch: string): CharRecord | null {
    return this.coreChars[ch] ?? null;
  }

  getCharReadings(chars: string[], dialect: string): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const ch of chars) {
      if (!ch || ch in out) continue;
      const rec = this.coreChars[ch];
      if (!rec?.r) continue;
      const list = rec.r[dialect] ?? rec.r.huiyang ?? [];
      if (list.length > 0) out[ch] = list;
    }
    return out;
  }

  getHomophones(
    dialect: string,
    readings: string[],
    excludeChar: string,
    limit = 28,
  ): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    const gradeRank = (g?: string) => (g === "A" ? 0 : g === "B" ? 1 : g === "C" ? 2 : 3);
    for (const raw of readings) {
      const hpp = raw.trim();
      if (!hpp || hpp in out) continue;
      const hits = this.charPyExact.get(hpp.toLowerCase()) ?? [];
      const seen = new Set<string>();
      const matched: Array<{ ch: string; rank: number; cwLen: number; isBmp: boolean; cp: number }> = [];
      for (let i = 0; i < hits.length; i += 1) {
        const ch = hits[i].ch;
        if (!ch || ch === excludeChar || seen.has(ch)) continue;
        const rec = this.coreChars[ch];
        if (!rec?.r?.[dialect]?.includes(hpp)) continue;
        seen.add(ch);
        const cp = ch.codePointAt(0) ?? 0;
        matched.push({
          ch,
          rank: gradeRank(rec.g),
          cwLen: rec.cw?.length ?? 0,
          isBmp: cp <= 0xffff,
          cp,
        });
      }
      if (matched.length === 0) continue;
      matched.sort(
        (a, b) =>
          a.rank - b.rank ||
          b.cwLen - a.cwLen ||
          (a.isBmp === b.isBmp ? 0 : a.isBmp ? -1 : 1) ||
          a.cp - b.cp,
      );
      out[hpp] = matched.slice(0, limit).map((m) => m.ch);
    }
    return out;
  }

  search(rawQuery: string, filters: SearchFilters = {}): SearchResultItem[] {
    return this.searchWithStats(rawQuery, filters).results;
  }

  searchWithStats(
    rawQuery: string,
    filters: SearchFilters = {},
  ): { results: SearchResultItem[]; totalMatches: number; capped: boolean } {
    const q = rawQuery.trim();
    if (!q) return { results: [], totalMatches: 0, capped: false };

    const qLower = q.toLowerCase();
    const qNoSpace = qLower.replace(WS_RE, "");
    const qNoTone = qLower
      .split(WS_RE)
      .map((t) => stripTone(t))
      .join(" ");
    const qFuzzy = fuzzyPinyinKey(q);
    const qHasHan = HAN_TEST.test(q);
    const qIsLatin = !qHasHan && LATIN_TEST.test(q);
    const qTrad = [...q].map((ch) => this.simpTrad[ch] ?? ch).join("");
    const limit = filters.limit ?? 80;
    const dialectBit = filters.dialectBit;
    const gradeFilter = filters.grade;

    const heap: HeapItem[] = [];
    let totalMatches = 0;

    // 1. Character results (when query is short Han)
    if (filters.type !== "word" && qHasHan) {
      const chars = [...q];
      if (chars.length <= 2) {
        const targetChars = new Set([chars[0], this.simpTrad[chars[0]] ?? chars[0]]);
        if (chars.length === 2) {
          targetChars.add(chars[1]);
          targetChars.add(this.simpTrad[chars[1]] ?? chars[1]);
        }
        const charScore = chars.length === 1 ? 1500 : 880;
        for (const ch of targetChars) {
          const rec = this.coreChars[ch];
          if (!rec) continue;
          const readings = rec.r ?? {};
          const dialectKeys = Object.keys(readings);
          let dMask = 0;
          for (let dIdx = 0; dIdx < dialectKeys.length; dIdx += 1) {
            dMask |= DIALECT_SLUG_BIT[dialectKeys[dIdx]] ?? 0;
          }
          if (dialectBit != null && (dMask & dialectBit) === 0) continue;
          const charGrade = rec.g ?? (rec.mc ? "B" : "U");
          if (gradeFilter && gradeFilter !== "ALL" && charGrade !== gradeFilter) continue;
          const hyP = readings.huiyang?.[0] ?? Object.values(readings)[0]?.[0] ?? "";
          const charItem: SearchResultItem = {
            kind: "char",
            headword: ch,
            simp: rec.s ?? "",
            primaryHpp: hyP,
            charReadings: readings,
            charReadingMc: rec.rmc ?? {},
            dialectMask: dMask,
            dialectCount: dialectKeys.length,
            grade: charGrade,
            zhSnippet: rec.zh ?? (rec.mc ? `《廣韻》${rec.mc}` : ""),
            enSnippet: rec.en ?? "",
            match: "exact",
            score: charScore,
          };
          totalMatches += 1;
          pushTopK(heap, { score: charScore, len: 1, headword: ch, docId: -1, match: "exact", charItem }, limit);
        }
      }
    } else if (filters.type !== "word" && qIsLatin && !qLower.includes(" ")) {
      // Single-syllable multi-dialect character pinyin lookup
      const bestByChar = new Map<string, { score: number; match: MatchKind; hpp: string; dMask: number }>();
      const considerCharHits = (hits: CharPyHit[] | undefined, baseScore: number, match: MatchKind) => {
        if (!hits) return;
        for (let k = 0; k < hits.length; k += 1) {
          const hit = hits[k];
          if (dialectBit != null && (hit.dMask & dialectBit) === 0) continue;
          const prev = bestByChar.get(hit.ch);
          if (!prev || baseScore > prev.score) {
            bestByChar.set(hit.ch, { score: baseScore, match, hpp: hit.hpp, dMask: hit.dMask });
          }
        }
      };

      considerCharHits(this.charPyExact.get(qLower), 920, "pinyin");
      considerCharHits(this.charPyToneless.get(qNoTone), 800, "pinyin");
      if (qFuzzy.length >= 2) {
        considerCharHits(this.charPyFuzzy.get(qFuzzy), 640, "fuzzy");
      }

      for (const [ch, best] of bestByChar.entries()) {
        const rec = this.coreChars[ch];
        if (!rec) continue;
        const charGrade = rec.g ?? (rec.mc ? "B" : "U");
        if (gradeFilter && gradeFilter !== "ALL" && charGrade !== gradeFilter) continue;
        const dc = Object.keys(rec.r ?? {}).length;
        const totalScore = best.score + Math.round(gradeBonus(charGrade) / 4) + Math.min(40, dc * 4);
        const charItem: SearchResultItem = {
          kind: "char",
          headword: ch,
          simp: rec.s ?? "",
          primaryHpp: best.hpp,
          charReadings: rec.r ?? {},
          charReadingMc: rec.rmc ?? {},
          dialectMask: best.dMask,
          dialectCount: dc,
          grade: charGrade,
          zhSnippet: rec.zh ?? (rec.mc ? `《廣韻》${rec.mc}` : ""),
          enSnippet: rec.en ?? "",
          match: best.match,
          score: totalScore,
        };
        totalMatches += 1;
        pushTopK(
          heap,
          { score: totalScore, len: 1, headword: ch, docId: -1, match: best.match, charItem },
          limit,
        );
      }
    }

    // 2. Word search via inverted posting lists
    if (filters.type !== "char" && this.rows.length > 0 && (qHasHan || qIsLatin)) {
      this.visitStamp += 1;
      if (this.visitStamp >= 0xffffffff) {
        this.visited.fill(0);
        this.visitStamp = 1;
      }
      const stamp = this.visitStamp;
      const cands: number[] = [];
      const pushList = (list: number[] | undefined) => {
        if (!list) return;
        for (let k = 0; k < list.length; k += 1) {
          const id = list[k];
          if (this.visited[id] !== stamp) {
            this.visited[id] = stamp;
            cands.push(id);
          }
        }
      };

      if (qHasHan) {
        const getHanCands = (s: string): number[] | undefined => {
          const lists: number[][] = [];
          const seen = new Set<string>();
          for (const ch of s) {
            if ((ch.codePointAt(0) ?? 0) >= 0x3400 && !seen.has(ch)) {
              seen.add(ch);
              const p = this.hanCharIdx.get(ch);
              if (!p) return undefined;
              lists.push(p);
            }
          }
          return lists.length > 0 ? intersectSorted(lists) : undefined;
        };
        pushList(getHanCands(q));
        if (qTrad !== q) pushList(getHanCands(qTrad));
      } else if (qIsLatin) {
        if (qNoSpace.length >= 3) pushList(this.pyP3.get(qNoSpace.slice(0, 3)));
        else if (qNoSpace.length === 2) pushList(this.pyP2.get(qNoSpace));
        else if (qNoSpace.length === 1) pushList(this.pyP1.get(qNoSpace));

        if (qNoTone.length >= 3) pushList(this.pyP3.get(qNoTone.slice(0, 3)));
        else if (qNoTone.length === 2) pushList(this.pyP2.get(qNoTone));
        else if (qNoTone.length === 1) pushList(this.pyP1.get(qNoTone));

        if (qLower !== qNoTone) {
          if (qLower.length >= 3) pushList(this.pyP3.get(qLower.slice(0, 3)));
          else if (qLower.length === 2) pushList(this.pyP2.get(qLower));
          else if (qLower.length === 1) pushList(this.pyP1.get(qLower));
        }

        if (qFuzzy.length === 2) pushList(this.fuzzyExact.get(qFuzzy));
        else if (qFuzzy.length >= 3) pushList(this.fuzzyP3.get(qFuzzy.slice(0, 3)));

        if (qLower.length >= 3) {
          const triLists: number[][] = [];
          const seenTri = new Set<string>();
          const maxPos = qLower.length - 3;
          let missing = false;
          for (let p = 0; p <= maxPos; p += 2) {
            const tri = qLower.slice(p, p + 3);
            if (!seenTri.has(tri)) {
              seenTri.add(tri);
              const l = this.enTriIdx.get(tri);
              if (!l) {
                missing = true;
                break;
              }
              triLists.push(l);
            }
          }
          if (!missing && maxPos % 2 !== 0) {
            const tri = qLower.slice(maxPos, maxPos + 3);
            if (!seenTri.has(tri)) {
              const l = this.enTriIdx.get(tri);
              if (!l) missing = true;
              else triLists.push(l);
            }
          }
          if (!missing && triLists.length > 0) pushList(intersectSorted(triLists));
        } else {
          const toks = qLower.match(EN_WORD_RE);
          if (toks && toks.length > 0) {
            const wLists: number[][] = [];
            let missing = false;
            for (let t = 0; t < toks.length; t += 1) {
              const l = this.enWordIdx.get(toks[t]);
              if (!l) {
                missing = true;
                break;
              }
              wLists.push(l);
            }
            if (!missing && wLists.length > 0) pushList(intersectSorted(wLists));
          }
        }
      }

      const wordBoundary = qIsLatin ? new RegExp(`\\b${escapeRegExp(qLower)}\\b`) : null;
      const qPipe = `|${q}|`;
      const qTradPipe = `|${qTrad}|`;

      for (let idx = 0; idx < cands.length; idx += 1) {
        const i = cands[idx];
        const row = this.rows[i];
        const [hw, simp, , toneless, dMask, grade, , , mdPipe] = row;

        if (dialectBit != null && (dMask & dialectBit) === 0) continue;
        if (gradeFilter && gradeFilter !== "ALL" && grade !== gradeFilter) continue;

        let match: MatchKind | null = null;
        let score = 0;
        let matchedHpp: string | undefined;

        if (qHasHan) {
          if (hw === q || hw === qTrad || (simp && simp === q)) {
            match = "exact";
            score = 1200;
          } else if (
            mdPipe &&
            (this.mdPadded[i].includes(qPipe) || this.mdPadded[i].includes(qTradPipe))
          ) {
            match = "mandarin";
            score = 1040;
          } else if (hw.startsWith(q) || hw.startsWith(qTrad) || (simp && simp.startsWith(q))) {
            match = "prefix";
            score = 860 - Math.min(80, this.hwLen[i] * 8);
          } else if (mdPipe && (mdPipe.includes(q) || mdPipe.includes(qTrad))) {
            match = "mandarin";
            score = 680;
          } else if (hw.includes(q) || hw.includes(qTrad) || (simp && simp.includes(q))) {
            match = "contains";
            score = 620 - Math.min(80, this.hwLen[i] * 6);
          } else {
            const zc = this.zhClean[i];
            if (zc && (zc.includes(q) || zc.includes(qTrad))) {
              match = "mandarin";
              score = 520;
            }
          }
        } else {
          const consider = (s: number, m: MatchKind, hp?: string) => {
            if (s > score) {
              score = s;
              match = m;
              matchedHpp = hp;
            }
          };

          const hwP = this.hppLow[i];
          const hwNS = this.hppNoSpace[i];
          const tlNS = this.tonelessNoSpace[i];
          const enLow = this.enLow[i];
          const fk = this.fuzzyKey[i];

          if (hwP === qLower || toneless === qNoTone) {
            consider(1080, "pinyin");
          } else if (hwNS === qNoSpace || tlNS === qNoSpace) {
            consider(1020, "pinyin");
          } else if (toneless.startsWith(qNoTone) || hwP.startsWith(qLower)) {
            consider(760, "pinyin");
          } else if (qFuzzy.length >= 2) {
            if (fk === qFuzzy) {
              consider(710, "fuzzy");
            } else if (qFuzzy.length >= 3 && fk.startsWith(qFuzzy)) {
              consider(540, "fuzzy");
            }
          }

          const alts = this.altProns[i];
          if (alts) {
            for (let a = 0; a < alts.length; a += 1) {
              const alt = alts[a];
              if (alt.low === qLower || alt.toneless === qNoTone) {
                consider(1075, "pinyin", alt.raw);
                break;
              } else if (alt.noSpace === qNoSpace || alt.tonelessNoSpace === qNoSpace) {
                consider(1015, "pinyin", alt.raw);
              } else if (alt.toneless.startsWith(qNoTone) || alt.low.startsWith(qLower)) {
                consider(755, "pinyin", alt.raw);
              } else if (qFuzzy.length >= 2) {
                if (alt.fuzzy === qFuzzy) {
                  consider(705, "fuzzy", alt.raw);
                } else if (qFuzzy.length >= 3 && alt.fuzzy.startsWith(qFuzzy)) {
                  consider(535, "fuzzy", alt.raw);
                }
              }
            }
          }

          if (enLow && enLow.includes(qLower)) {
            if (wordBoundary!.test(enLow)) {
              consider(grade === "A" ? 990 : 840, "english");
            } else if (qLower.length >= 3) {
              consider(600, "english");
            }
          }
        }

        if (!match) continue;
        totalMatches += 1;
        const totalScore = score + this.baseBonus[i];
        if (heap.length >= limit && totalScore < heap[0].score) continue;
        pushTopK(
          heap,
          { score: totalScore, len: this.hwLen[i], headword: hw, docId: i, match, matchedHpp },
          limit,
        );
      }
    }

    heap.sort((a, b) => (isBetter(a, b) ? -1 : isBetter(b, a) ? 1 : 0));

    const out: SearchResultItem[] = new Array(heap.length);
    for (let i = 0; i < heap.length; i += 1) {
      const item = heap[i];
      if (item.charItem) {
        out[i] = item.charItem;
      } else {
        const docId = item.docId;
        const [hw, simp, primaryHpp, , dMask, grade, zhSnip, enSnip] = this.rows[docId];
        out[i] = {
          kind: "word",
          headword: hw,
          simp,
          primaryHpp: item.matchedHpp || primaryHpp,
          dialectMask: dMask,
          dialectCount: this.dCount[docId],
          grade,
          zhSnippet: zhSnip,
          enSnippet: enSnip,
          match: item.match,
          score: item.score,
        };
      }
    }
    return { results: out, totalMatches, capped: totalMatches > out.length };
  }

  computeSidebarChars(
    rawQuery: string,
    results: SearchResultItem[],
    activeDialect: string,
  ): SidebarCharPreview[] {
    const seen = new Set<string>();
    const list: SidebarCharPreview[] = [];

    const addChar = (ch: string) => {
      if (!ch || seen.has(ch)) return;
      const rec = this.coreChars[ch];
      if (!rec) return;
      seen.add(ch);
      const sourceDialect = rec.r?.[activeDialect] ? activeDialect : "huiyang";
      const readings = rec.r?.[sourceDialect] ?? [];
      const alignedMc = rec.rmc?.[sourceDialect] ?? [];
      const mcPositions = alignedMc.some(Boolean)
        ? alignedMc
        : rec.mc
          ? [rec.mc, ...(rec.mce ?? []).map(([position]) => position)]
          : [];
      list.push({
        ch,
        hpp: readings[0] ?? "",
        hpps: readings,
        hppMc: rec.rmc?.[sourceDialect] ?? [],
        mc: mcPositions.filter(Boolean).join(" · "),
        zh: rec.zh,
        en: rec.en,
        grade: rec.g,
      });
    };

    for (let i = 0; i < results.length; i += 1) {
      if (results[i].kind === "char") addChar(results[i].headword);
      if (list.length >= 8) break;
    }

    if (list.length < 8) {
      for (const ch of Array.from(rawQuery.trim())) {
        if (!HAN_TEST.test(ch)) continue;
        addChar(ch);
        const mapped = this.simpTrad[ch];
        if (mapped) addChar(mapped);
        if (list.length >= 8) break;
      }
    }

    return list.slice(0, 8);
  }
}
