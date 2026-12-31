const HAN_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]/u;

/**
 * Compute debounce delay (ms) before automatically expanding the centered Hero
 * into the docked Search Workspace.
 *
 * - Empty or whitespace-only -> null (stay in Hero)
 * - 1+ CJK character -> 180ms (single Hanzi is already a meaningful morpheme)
 * - 2+ non-Hanzi characters (Latin/digits/pinyin) -> 240ms
 * - 1 single Latin letter/digit -> null (prevent jarring jump on first keystroke)
 */
export function getHeroAutoSearchDelay(rawQuery: string): number | null {
  const q = rawQuery.trim();
  if (!q) return null;
  if (HAN_RE.test(q)) return 180;
  if (Array.from(q).length >= 2) return 240;
  return null;
}
