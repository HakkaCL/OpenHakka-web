/**
 * Compute debounce delay (ms) before expanding the centered Hero into the docked
 * Search Workspace.
 *
 * - Empty or whitespace-only -> null (stay in Hero)
 * - Any non-empty character (CJK, Latin, digits) -> 0 (animate immediately;
 *   the 460ms underline glide + IME composition guard provide smooth buffering)
 */
export function getHeroAutoSearchDelay(rawQuery: string): number | null {
  if (!rawQuery.trim()) return null;
  return 0;
}
