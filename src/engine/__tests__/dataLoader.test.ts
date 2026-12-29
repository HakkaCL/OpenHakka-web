import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadCoreChars,
  loadManifest,
  loadSearchCore,
  loadWordRecord,
  resetDataLoaderCache,
} from "../dataLoader";
import { padBucket, wordBucketIndex } from "../hash";

describe("dataLoader cache busting", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetDataLoaderCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("fetches manifest.json unversioned and appends builtAt ?v= to subsequent shards", async () => {
    const builtAt = "2026-12-29T03:00:00+00:00";
    const expectedQuery = `?v=${encodeURIComponent(builtAt)}`;
    const calls: string[] = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      const body = url.startsWith("/data/manifest.json")
        ? { builtAt }
        : url.startsWith("/data/word_buckets/")
          ? { 發夢: { w: "發夢" } }
          : {};
      return {
        ok: true,
        status: 200,
        json: async () => body,
      } as Response;
    }) as typeof fetch;

    await loadManifest();
    await loadCoreChars();
    await loadSearchCore();
    const word = await loadWordRecord("發夢");

    const bucket = padBucket(wordBucketIndex("發夢"));
    expect(word).toEqual({ w: "發夢" });
    expect(calls).toEqual([
      "/data/manifest.json",
      `/data/core_chars.json${expectedQuery}`,
      `/data/search_core.json${expectedQuery}`,
      `/data/word_buckets/w${bucket}.json${expectedQuery}`,
    ]);
  });
});
