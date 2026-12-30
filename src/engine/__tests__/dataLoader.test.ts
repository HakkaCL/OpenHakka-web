import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadCoreChars,
  loadHakkaCertEntry,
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

  it("returns null without fetching when manifest disables hakka_cert_ncnd (--skip-nc)", async () => {
    const builtAt = "2026-12-30T06:00:00+00:00";
    const calls: string[] = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => (url.startsWith("/data/manifest.json") ? { builtAt, counts: {} } : {}),
      } as Response;
    }) as typeof fetch;

    await loadManifest();
    const res = await loadHakkaCertEntry("發燒");
    expect(res).toBeNull();
    expect(calls).toEqual(["/data/manifest.json"]);
  });

  it("loads hakka_cert_ncnd shard and falls back to Hakka orthographic variants", async () => {
    const builtAt = "2026-12-30T06:00:00+00:00";
    const expectedQuery = `?v=${encodeURIComponent(builtAt)}`;
    const primaryBucket = padBucket(wordBucketIndex("唔見忒"));
    const variantBucket = padBucket(wordBucketIndex("毋見忒"));
    const calls: string[] = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      let body: unknown = {};
      if (url.startsWith("/data/manifest.json")) {
        body = { builtAt, counts: { hakkaCertNcndEntries: 8600 } };
      } else if (url.includes(`/hakka_cert_ncnd/h${variantBucket}.json`)) {
        body = { 毋見忒: { title: "毋見忒", items: [] } };
      }
      return {
        ok: true,
        status: 200,
        json: async () => body,
      } as Response;
    }) as typeof fetch;

    await loadManifest();
    const entry = await loadHakkaCertEntry("唔見忒");
    expect(entry).toEqual({ title: "毋見忒", items: [] });
    expect(calls[0]).toBe("/data/manifest.json");
    expect(calls[1]).toBe(`/data/hakka_cert_ncnd/h${primaryBucket}.json${expectedQuery}`);
    expect(calls).toContain(`/data/hakka_cert_ncnd/h${variantBucket}.json${expectedQuery}`);
  });
});
