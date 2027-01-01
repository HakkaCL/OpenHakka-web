import type {
  AnnotatorLexicon,
  CharRecord,
  CldfReading,
  HakkaCertEntry,
  HistLexEntry,
  Manifest,
  MoeEntry,
  ReviewQueueData,
  SearchRow,
  WordRecord,
} from "../types";
import bootManifestData from "virtual:openhakka-boot-manifest";
import { charBucketIndex, padBucket, wordBucketIndex } from "./hash";
import { generateHakkaVariants } from "./variants";

const BASE = "/data";

const jsonCache = new Map<string, Promise<unknown>>();
let dataVersion = "";
let hakkaCertNcndEnabled: boolean | null = null;

export function applyManifest(m: Manifest): void {
  if (m.builtAt) dataVersion = m.builtAt;
  hakkaCertNcndEnabled = (m.counts?.hakkaCertNcndEntries ?? 0) > 0;
}

/** The build-time manifest lets the first screen render without waiting for the network. */
export function getBootManifest(): Manifest | null {
  if (
    !bootManifestData ||
    typeof bootManifestData !== "object" ||
    !bootManifestData.builtAt ||
    !bootManifestData.counts ||
    !Array.isArray(bootManifestData.dialects)
  ) {
    return null;
  }
  return bootManifestData;
}

const bootManifest = getBootManifest();
if (bootManifest) applyManifest(bootManifest);

export function resetDataLoaderCache(): void {
  jsonCache.clear();
  dataVersion = "";
  hakkaCertNcndEnabled = null;
}

function fetchJson<T>(relPath: string, versioned = true): Promise<T> {
  const qs = versioned && dataVersion ? `?v=${encodeURIComponent(dataVersion)}` : "";
  const url = `${BASE}/${relPath}${qs}`;
  const existing = jsonCache.get(url);
  if (existing) return existing as Promise<T>;
  const promise = fetch(url).then((res) => {
    if (!res.ok) {
      jsonCache.delete(url);
      throw new Error(`Failed to load ${url} (HTTP ${res.status})`);
    }
    return res.json() as Promise<T>;
  });
  jsonCache.set(url, promise);
  return promise;
}

export function loadManifest(): Promise<Manifest> {
  return fetchJson<Manifest>("manifest.json", false).then((m) => {
    applyManifest(m);
    return m;
  });
}

export function loadCoreChars(): Promise<Record<string, CharRecord>> {
  return fetchJson<Record<string, CharRecord>>("core_chars.json");
}

export function loadSearchCore(): Promise<SearchRow[]> {
  return fetchJson<SearchRow[]>("search_core.json");
}

export function loadSearchExtended(): Promise<SearchRow[]> {
  return fetchJson<SearchRow[]>("search_extended.json");
}

export async function loadWordRecord(headword: string): Promise<WordRecord | null> {
  const b = padBucket(wordBucketIndex(headword));
  const bucket = await fetchJson<Record<string, WordRecord>>(`word_buckets/w${b}.json`);
  return bucket[headword] ?? null;
}

export async function loadCldfCharReadings(ch: string): Promise<CldfReading[]> {
  const b = padBucket(charBucketIndex(ch));
  const bucket = await fetchJson<Record<string, CldfReading[]>>(`cldf_buckets/c${b}.json`);
  return bucket[ch] ?? [];
}

export function loadAnnotatorLexicon(slug: string): Promise<AnnotatorLexicon> {
  return fetchJson<AnnotatorLexicon>(`annotator/${slug}.json`);
}

export function loadReviewQueue(): Promise<ReviewQueueData> {
  return fetchJson<ReviewQueueData>("review_queue.json");
}

export async function loadMoeEntry(title: string): Promise<MoeEntry | null> {
  const b = padBucket(wordBucketIndex(title));
  const bucket = await fetchJson<Record<string, MoeEntry>>(`moe_nd/m${b}.json`);
  if (bucket[title]) return bucket[title];
  for (const alt of generateHakkaVariants(title, 6)) {
    const ab = padBucket(wordBucketIndex(alt));
    const altBucket = await fetchJson<Record<string, MoeEntry>>(`moe_nd/m${ab}.json`);
    if (altBucket[alt]) return altBucket[alt];
  }
  return null;
}

export async function loadHakkaCertEntry(title: string): Promise<HakkaCertEntry | null> {
  if (hakkaCertNcndEnabled === false) return null;
  const loadShard = async (key: string): Promise<Record<string, HakkaCertEntry> | null> => {
    const b = padBucket(wordBucketIndex(key));
    try {
      return await fetchJson<Record<string, HakkaCertEntry>>(`hakka_cert_ncnd/h${b}.json`);
    } catch {
      return null;
    }
  };
  const bucket = await loadShard(title);
  if (bucket?.[title]) return bucket[title];
  for (const alt of generateHakkaVariants(title, 6)) {
    const altBucket = await loadShard(alt);
    if (altBucket?.[alt]) return altBucket[alt];
  }
  return null;
}

export async function loadHistLexEntry(title: string): Promise<HistLexEntry | null> {
  const loadShard = async (key: string): Promise<Record<string, HistLexEntry> | null> => {
    const b = padBucket(wordBucketIndex(key));
    try {
      return await fetchJson<Record<string, HistLexEntry>>(`hist_lex/x${b}.json`);
    } catch {
      return null;
    }
  };
  const bucket = await loadShard(title);
  if (bucket?.[title]) return bucket[title];
  for (const alt of generateHakkaVariants(title, 6)) {
    const altBucket = await loadShard(alt);
    if (altBucket?.[alt]) return altBucket[alt];
  }
  return null;
}

export function prefetchWord(headword: string): void {
  if (!headword) return;
  void loadWordRecord(headword).catch(() => {});
  void loadMoeEntry(headword).catch(() => {});
  if (hakkaCertNcndEnabled !== false) void loadHakkaCertEntry(headword).catch(() => {});
  void loadHistLexEntry(headword).catch(() => {});
}

export function prefetchChar(ch: string): void {
  if (!ch) return;
  void loadCldfCharReadings(ch).catch(() => {});
  void loadMoeEntry(ch).catch(() => {});
  if (hakkaCertNcndEnabled !== false) void loadHakkaCertEntry(ch).catch(() => {});
  void loadHistLexEntry(ch).catch(() => {});
}
