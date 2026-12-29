import type { AnnotatorLexicon } from "../types";
import { applyNlFuzzy, splitTone } from "./phonology";

export type TokenSource = "word" | "char" | "variant" | "predicted" | "custom" | "oov";

export interface AnnotatedChar {
  /** Index inside the annotated sequence (stable key for single-char override) */
  idx: number;
  char: string;
  pron: string | null;
  candidates: string[];
  source: TokenSource;
  /** True when the underlying char/word has multiple candidate readings */
  isPolyphone: boolean;
  /** Matched multi-char word (if any) */
  word?: string;
}

const LEN_UNIT = 1000;
const DEFAULT_WORD_WEIGHT = 10;
const CUSTOM_WORD_WEIGHT = 1_000_000;

function toCodePoints(text: string): string[] {
  return Array.from(text);
}

function toTrad(chars: string[], simpTrad: Record<string, string>): string {
  return chars.map((c) => simpTrad[c] ?? c).join("");
}

function dedupFuzzy(prons: string[], nlFuzzy: boolean): string[] {
  if (!nlFuzzy) return prons;
  const out: string[] = [];
  for (const p of prons) {
    const mapped = p
      .split(/\s+/)
      .map((s) => applyNlFuzzy(s))
      .join(" ");
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}

function lookupWord(
  chunk: string,
  chunkChars: string[],
  lex: AnnotatorLexicon,
  customWords: Map<string, string>,
): { prons: string[]; weight: number; source: TokenSource } | null {
  const custom = customWords.get(chunk);
  if (custom) {
    return { prons: [custom], weight: CUSTOM_WORD_WEIGHT, source: "custom" };
  }
  const hit = lex.words[chunk];
  if (hit && hit.length > 0) {
    return {
      prons: hit,
      weight: lex.weights[chunk] ?? DEFAULT_WORD_WEIGHT,
      source: "word",
    };
  }
  const trad = toTrad(chunkChars, lex.simpTrad);
  if (trad !== chunk) {
    const customT = customWords.get(trad);
    if (customT) {
      return { prons: [customT], weight: CUSTOM_WORD_WEIGHT, source: "custom" };
    }
    const hitT = lex.words[trad];
    if (hitT && hitT.length > 0) {
      return {
        prons: hitT,
        weight: lex.weights[trad] ?? DEFAULT_WORD_WEIGHT,
        source: "word",
      };
    }
  }
  return null;
}

function lookupChar(
  ch: string,
  lex: AnnotatorLexicon,
  customChars: Map<string, string>,
): { prons: string[]; source: TokenSource } {
  const custom = customChars.get(ch);
  if (custom) return { prons: [custom], source: "custom" };

  const hit = lex.chars[ch];
  if (hit && hit.length > 0) {
    const tag = lex.charTags[ch];
    return {
      prons: hit,
      source: tag === "v" ? "variant" : tag === "p" ? "predicted" : "char",
    };
  }

  const trad = lex.simpTrad[ch];
  if (trad) {
    const customT = customChars.get(trad);
    if (customT) return { prons: [customT], source: "custom" };
    const hitT = lex.chars[trad];
    if (hitT && hitT.length > 0) {
      const tag = lex.charTags[trad];
      return {
        prons: hitT,
        source: tag === "v" ? "variant" : tag === "p" ? "predicted" : "char",
      };
    }
  }

  return { prons: [], source: "oov" };
}

export interface AnnotateOptions {
  nlFuzzy?: boolean;
  sandhi?: boolean;
  /** Override readings for a word or single character across the whole passage */
  globalOverrides?: Record<string, string>;
  /** Override reading for one specific character position */
  indexOverrides?: Record<number, string>;
}

/**
 * Multi-dialect Viterbi DP segmenter & annotator (mirrors `to-hakka v0.2.0`).
 * Operates strictly on Unicode code points so Ext-B glyphs like `𠊎` align 1:1.
 */
export function annotateText(
  text: string,
  lex: AnnotatorLexicon,
  options: AnnotateOptions = {},
): AnnotatedChar[] {
  const nlFuzzy = options.nlFuzzy ?? false;
  const customWords = new Map<string, string>();
  const customChars = new Map<string, string>();
  if (options.globalOverrides) {
    for (const [k, v] of Object.entries(options.globalOverrides)) {
      if (!k || !v) continue;
      if (Array.from(k).length === 1) customChars.set(k, v.trim());
      else customWords.set(k, v.trim());
    }
  }

  const cps = toCodePoints(text);
  const n = cps.length;
  if (n === 0) return [];

  let maxWordLen = 1;
  for (const w of Object.keys(lex.words)) {
    const l = Array.from(w).length;
    if (l > maxWordLen) maxWordLen = l;
  }
  for (const w of customWords.keys()) {
    const l = Array.from(w).length;
    if (l > maxWordLen) maxWordLen = l;
  }
  if (maxWordLen > 12) maxWordLen = 12;

  type Span = { end: number; prons: string[]; source: TokenSource; word?: string };
  const dp: number[] = new Array(n + 1).fill(-Infinity);
  const back: Array<Span | null> = new Array(n + 1).fill(null);
  dp[n] = 0;

  for (let i = n - 1; i >= 0; i -= 1) {
    // 1-char baseline step
    const chRes = lookupChar(cps[i], lex, customChars);
    let bestScore = (chRes.source === "custom" ? CUSTOM_WORD_WEIGHT : 0) + dp[i + 1];
    let bestSpan: Span = {
      end: i + 1,
      prons: chRes.prons,
      source: chRes.source,
    };

    // Multi-char word candidates (length 2..maxWordLen)
    const upper = Math.min(maxWordLen, n - i);
    for (let L = 2; L <= upper; L += 1) {
      const slice = cps.slice(i, i + L);
      const chunk = slice.join("");
      const wHit = lookupWord(chunk, slice, lex, customWords);
      if (!wHit) continue;
      const firstSyls = wHit.prons[0].split(/\s+/);
      if (firstSyls.length !== L) continue;
      const score = (L - 1) * LEN_UNIT + wHit.weight + dp[i + L];
      if (score > bestScore) {
        bestScore = score;
        bestSpan = {
          end: i + L,
          prons: wHit.prons,
          source: wHit.source,
          word: chunk,
        };
      }
    }

    dp[i] = bestScore;
    back[i] = bestSpan;
  }

  const out: AnnotatedChar[] = [];
  let i = 0;
  while (i < n) {
    const span = back[i];
    if (!span) break;
    const len = span.end - i;
    if (len === 1) {
      const ch = cps[i];
      const rawCands = dedupFuzzy(span.prons, nlFuzzy);
      const override = options.indexOverrides?.[i];
      const cands = override ? [override, ...rawCands.filter((c) => c !== override)] : rawCands;
      out.push({
        idx: i,
        char: ch,
        pron: cands[0] ?? null,
        candidates: cands,
        source: override ? "custom" : span.source,
        isPolyphone: rawCands.length > 1,
      });
    } else {
      for (let pos = 0; pos < len; pos += 1) {
        const ch = cps[i + pos];
        const candsRaw: string[] = [];
        for (const wp of span.prons) {
          const syls = wp.split(/\s+/);
          if (syls.length === len && !candsRaw.includes(syls[pos])) {
            candsRaw.push(syls[pos]);
          }
        }
        const fallback = lookupChar(ch, lex, customChars);
        for (const fp of fallback.prons) {
          if (!candsRaw.includes(fp)) candsRaw.push(fp);
        }
        const rawCands = dedupFuzzy(candsRaw, nlFuzzy);
        const override = options.indexOverrides?.[i + pos];
        const cands = override ? [override, ...rawCands.filter((c) => c !== override)] : rawCands;
        out.push({
          idx: i + pos,
          char: ch,
          pron: cands[0] ?? null,
          candidates: cands,
          source: override ? "custom" : span.source,
          isPolyphone: fallback.prons.length > 1 || span.prons.length > 1,
          word: span.word,
        });
      }
    }
    i = span.end;
  }

  if (options.sandhi && lex.dialect === "meixian") {
    for (let k = 0; k < out.length - 1; k += 1) {
      const cur = out[k];
      const nxt = out[k + 1];
      if (!cur.pron || cur.source === "custom" || !nxt.pron) continue;
      const { base, tone } = splitTone(cur.pron);
      const nextTone = splitTone(nxt.pron).tone.replace(/\*.*$/, "");
      if ((tone === "1" || tone === "5") && (nextTone === "2" || nextTone === "3" || nextTone === "7")) {
        cur.pron = `${base}${tone}*`;
      }
    }
  }

  return out;
}
