import type { CharRecord, QualityGrade, SearchRow } from "../types";
import { fuzzyPinyinKey, stripTone } from "./phonology";

export type MatchKind = "exact" | "prefix" | "contains" | "mandarin" | "english" | "pinyin" | "fuzzy";

export interface SearchResultItem {
  kind: "word" | "char";
  headword: string;
  simp: string;
  primaryHpp: string;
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

const HAN_TEST = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]/u;

export function runUnifiedSearch(
  rawQuery: string,
  searchCore: SearchRow[],
  searchExtended: SearchRow[] | null,
  coreChars: Record<string, CharRecord>,
  simpTrad: Record<string, string>,
  filters: SearchFilters = {},
): SearchResultItem[] {
  const q = rawQuery.trim();
  if (!q) return [];

  const qLower = q.toLowerCase();
  const qNoTone = qLower
    .split(/\s+/)
    .map((t) => stripTone(t))
    .join(" ");
  const qFuzzy = fuzzyPinyinKey(q);
  const qHasHan = HAN_TEST.test(q);
  const qIsLatin = /^[a-zA-Z0-9\s'"*\-]+$/.test(q);
  const qTrad = [...q].map((ch) => simpTrad[ch] ?? ch).join("");
  const limit = filters.limit ?? 80;

  const results: SearchResultItem[] = [];
  const seenKeys = new Set<string>();

  // 1. Character results (when query is short Han or Latin reading)
  if (filters.type !== "word") {
    const chars = [...q];
    if (qHasHan && chars.length <= 2) {
      const targetChars = new Set([chars[0], simpTrad[chars[0]] ?? chars[0]]);
      if (chars.length === 2) {
        targetChars.add(chars[1]);
        targetChars.add(simpTrad[chars[1]] ?? chars[1]);
      }
      for (const ch of targetChars) {
        const rec = coreChars[ch];
        if (!rec) continue;
        const hyP = rec.r?.huiyang?.[0] ?? Object.values(rec.r ?? {})[0]?.[0] ?? "";
        results.push({
          kind: "char",
          headword: ch,
          simp: rec.s ?? "",
          primaryHpp: hyP,
          dialectMask: 0,
          dialectCount: Object.keys(rec.r ?? {}).length,
          grade: rec.g ?? (rec.mc ? "B" : "U"),
          zhSnippet: rec.zh ?? (rec.mc ? `《廣韻》${rec.mc}` : ""),
          enSnippet: rec.en ?? "",
          match: "exact",
          score: chars.length === 1 ? 1500 : 880,
        });
        seenKeys.add(`c:${ch}`);
      }
    }
  }

  // 2. Word search over core + extended arrays
  if (filters.type !== "char") {
    const scan = (rows: SearchRow[]) => {
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const [hw, simp, primaryHpp, toneless, dMask, grade, zhSnip, enSnip, mdPipe] = row;

        if (filters.dialectBit != null && (dMask & filters.dialectBit) === 0) continue;
        if (filters.grade && filters.grade !== "ALL" && grade !== filters.grade) continue;

        let match: MatchKind | null = null;
        let score = 0;

        if (qHasHan) {
          if (hw === q || hw === qTrad || (simp && simp === q)) {
            match = "exact";
            score = 1200;
          } else if (mdPipe && mdPipe.split("|").some((m) => m === q || m === qTrad)) {
            match = "mandarin";
            score = 1040;
          } else if (hw.startsWith(q) || hw.startsWith(qTrad) || (simp && simp.startsWith(q))) {
            match = "prefix";
            score = 860 - Math.min(80, [...hw].length * 8);
          } else if (mdPipe && (mdPipe.includes(q) || mdPipe.includes(qTrad))) {
            match = "mandarin";
            score = 680;
          } else if (hw.includes(q) || hw.includes(qTrad) || (simp && simp.includes(q))) {
            match = "contains";
            score = 620 - Math.min(80, [...hw].length * 6);
          } else if (zhSnip) {
            const zhClean = zhSnip.replace(/「[^」]*」/g, "");
            if (zhClean.includes(q) || zhClean.includes(qTrad)) {
              match = "mandarin";
              score = 520;
            }
          }
        } else if (qIsLatin) {
          const hwP = primaryHpp.toLowerCase();
          if (hwP === qLower || toneless === qNoTone) {
            match = "pinyin";
            score = 1080;
          } else if (hwP.replace(/\s+/g, "") === qLower.replace(/\s+/g, "")) {
            match = "pinyin";
            score = 1020;
          } else if (enSnip) {
            const enLow = enSnip.toLowerCase();
            const wordBoundary = new RegExp(`\\b${escapeRegExp(qLower)}\\b`);
            if (wordBoundary.test(enLow)) {
              match = "english";
              score = grade === "A" ? 990 : 840;
            } else if (qLower.length >= 3 && enLow.includes(qLower)) {
              match = "english";
              score = 600;
            }
          }
          if (!match && (toneless.startsWith(qNoTone) || hwP.startsWith(qLower))) {
            match = "pinyin";
            score = 760;
          } else if (!match && qFuzzy.length >= 2) {
            const fk = fuzzyPinyinKey(toneless);
            if (fk === qFuzzy) {
              match = "fuzzy";
              score = 710;
            } else if (qFuzzy.length >= 3 && fk.startsWith(qFuzzy)) {
              match = "fuzzy";
              score = 540;
            }
          }
        }

        if (!match) continue;
        const key = `w:${hw}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const dCount = popcount(dMask);
        score += gradeBonus(grade) + Math.min(100, dCount * 12);

        results.push({
          kind: "word",
          headword: hw,
          simp,
          primaryHpp,
          dialectMask: dMask,
          dialectCount: dCount,
          grade,
          zhSnippet: zhSnip,
          enSnippet: enSnip,
          match,
          score,
        });
      }
    };

    scan(searchCore);
    if (searchExtended) {
      scan(searchExtended);
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return [...a.headword].length - [...b.headword].length || a.headword.localeCompare(b.headword);
  });

  return results.slice(0, limit);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
