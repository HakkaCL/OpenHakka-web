export const NUM_BUCKETS = 256;

/**
 * Deterministic FNV-1a UTF-8 hash modulo NUM_BUCKETS.
 * Mirrors `bucket_index()` in `scripts/build_dict_data.py`.
 */
const encoder = new TextEncoder();

export function wordBucketIndex(text: string): number {
  const bytes = encoder.encode(text);
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i += 1) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % NUM_BUCKETS;
}

export function charBucketIndex(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0;
  return cp % NUM_BUCKETS;
}

export function padBucket(idx: number): string {
  return String(idx).padStart(3, "0");
}
