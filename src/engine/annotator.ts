import { applySandhi as hakkaApplySandhi } from "@hakkacl/hakka";
import type { AnnotatorLexicon } from "../types";
import { applyNlFuzzy, hasActiveSandhi, resolveDialectSlug } from "./phonology";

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
  /** Explicit surface tone value produced by tone sandhi (e.g. Meixian `45`) */
  sandhiToneValue?: string;
  /** Rule identifier from `@hakkacl/hakka` when tone sandhi modified this syllable */
  sandhiRule?: string;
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
 * Multi-dialect Viterbi DP segmenter & annotator (mirrors `to-hakka v0.2.1`).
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
  type Span = { end: number; prons: string[]; source: TokenSource; word?: string };
  const dp: number[] = new Array(n + 1).fill(-Infinity);
  const back: Array<Span | null> = new Array(n + 1).fill(null);
  dp[n] = 0;

  for (let i = n - 1; i >= 0; i -= 1) {
    let bestScore = -1;
    let bestSpan: Span | null = null;

    // Multi-char word candidates (longest-first tie-breaking to match to-hakka v0.2.1)
    const upper = Math.min(maxWordLen, n - i);
    for (let L = upper; L >= 2; L -= 1) {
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

    // 1-char step (matches to-hakka: word wins on exact tie, custom char still overrides)
    const chRes = lookupChar(cps[i], lex, customChars);
    const singleScore = (chRes.source === "custom" ? CUSTOM_WORD_WEIGHT : 0) + dp[i + 1];
    if (bestSpan === null || singleScore > bestScore) {
      bestScore = singleScore;
      bestSpan = {
        end: i + 1,
        prons: chRes.prons,
        source: chRes.source,
      };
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

  if (options.sandhi && hasActiveSandhi(lex.dialect)) {
    const resolved = resolveDialectSlug(lex.dialect);
    let runStart = 0;
    while (runStart < out.length) {
      while (runStart < out.length && !out[runStart].pron) runStart += 1;
      let runEnd = runStart;
      while (runEnd < out.length && out[runEnd].pron) runEnd += 1;
      const run = out.slice(runStart, runEnd);
      if (run.length >= 2) {
        const hppLine = run.map((t) => t.pron as string).join(" ");
        const chars = run.map((t) => t.char);
        try {
          const res = hakkaApplySandhi(hppLine, { dialect: resolved, chars });
          for (const ch of res.changes) {
            const tok = run[ch.index];
            if (!tok || tok.source === "custom") continue;
            const updated = res.syllables[ch.index];
            if (!updated) continue;
            tok.sandhiRule = ch.rule;
            if (updated.hpp !== tok.pron) {
              tok.pron = updated.hpp;
              tok.sandhiToneValue = updated.tone_value || undefined;
            } else if (updated.tone_value) {
              tok.pron = `${updated.base}${updated.tone}*`;
              tok.sandhiToneValue = updated.tone_value;
            }
          }
        } catch {
          // Skip sandhi on runs containing tokens that cannot be strictly parsed.
        }
      }
      runStart = runEnd;
    }
  }

  return out;
}
