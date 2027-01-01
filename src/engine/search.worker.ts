import type { CharRecord, SearchRow } from "../types";
import {
  SearchIndex,
  type SearchFilters,
  type SearchResultItem,
  type SidebarCharPreview,
} from "./searchIndex";

type IncomingMessage =
  | { type: "init"; builtAt: string }
  | { type: "retry"; builtAt: string }
  | {
      type: "search";
      id: number;
      query: string;
      filters: SearchFilters;
      includeSidebar?: boolean;
      activeDialect?: string;
    }
  | { type: "getChar"; id: number; ch: string }
  | { type: "getCharReadings"; id: number; chars: string[]; dialect: string }
  | { type: "getHomophones"; id: number; dialect: string; readings: string[]; excludeChar: string; limit: number };

type OutgoingMessage =
  | {
      type: "status";
      hotReady: boolean;
      searchCoreReady: boolean;
      coreCharsReady: boolean;
      extendedReady: boolean;
      wordIndexError: boolean;
      charIndexError: boolean;
    }
  | {
      type: "searchResult";
      id: number;
      results: SearchResultItem[];
      sidebarChars: SidebarCharPreview[];
      totalMatches: number;
      capped: boolean;
    }
  | {
      type: "charResult";
      id: number;
      ch: string;
      record: CharRecord | null;
    }
  | {
      type: "charReadingsResult";
      id: number;
      readings: Record<string, string[]>;
    }
  | {
      type: "homophonesResult";
      id: number;
      homophones: Record<string, string[]>;
    };

const CACHE_NAME = "openhakka-search-v2";

const workerSelf = globalThis as unknown as {
  addEventListener: typeof globalThis.addEventListener;
  postMessage(message: OutgoingMessage): void;
};

const index = new SearchIndex();
let initialized = false;
let cachePruned = false;
let hotReady = false;
let searchCoreReady = false;
let coreCharsReady = false;
let extendedReady = false;
let wordIndexError = false;
let charIndexError = false;
let wordTrackInFlight = false;
let charTrackInFlight = false;

function postStatus(): void {
  workerSelf.postMessage({
    type: "status",
    hotReady,
    searchCoreReady,
    coreCharsReady,
    extendedReady,
    wordIndexError,
    charIndexError,
  });
}

async function pruneOldCacheEntries(cache: Cache, currentSuffix: string): Promise<void> {
  if (!currentSuffix || cachePruned) return;
  cachePruned = true;
  try {
    const keys = await cache.keys();
    for (const req of keys) {
      if (!req.url.endsWith(currentSuffix)) {
        await cache.delete(req);
      }
    }
  } catch {
    // Ignore cache eviction errors
  }
}

async function fetchCached(
  relPath: string,
  builtAt: string,
  priority: RequestPriority = "auto",
): Promise<Response> {
  const suffix = builtAt ? `?v=${encodeURIComponent(builtAt)}` : "";
  const url = `/data/${relPath}${suffix}`;
  const init: RequestInit = { priority };

  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) return cached;

      const res = await fetch(url, init);
      if (!res.ok) {
        throw new Error(`Failed to load ${url} (HTTP ${res.status})`);
      }
      await cache.put(url, res.clone());
      void pruneOldCacheEntries(cache, suffix);
      return res;
    } catch {
      // Fall through to plain fetch if Cache API is unavailable or quota-limited
    }
  }

  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`Failed to load ${url} (HTTP ${res.status})`);
  }
  return res;
}

async function loadBinaryWordPipeline(builtAt: string): Promise<void> {
  // Start all three tiers together. Parsing and insertion still happen in
  // hot -> core -> extended order so ranking and de-duplication are unchanged.
  const hotPromise = fetchCached("search_hot.bin", builtAt);
  const corePromise = fetchCached("search_core.bin", builtAt);
  const extPromise = fetchCached("search_extended.bin", builtAt, "low").then(
    (res) => res,
    () => null,
  );
  void corePromise.catch(() => {});

  const hotRes = await hotPromise;
  const hotBuf = await hotRes.arrayBuffer();
  index.appendBinary(hotBuf);
  hotReady = true;
  postStatus();

  const coreRes = await corePromise;
  const coreBuf = await coreRes.arrayBuffer();
  index.appendBinary(coreBuf);
  searchCoreReady = true;
  postStatus();

  const extRes = await extPromise;
  if (extRes) {
    try {
      const extBuf = await extRes.arrayBuffer();
      index.appendBinary(extBuf);
    } catch {
      // Keep core results usable if extended shard fails
    }
  }
  extendedReady = true;
  postStatus();
}

async function loadJsonWordFallback(builtAt: string): Promise<void> {
  try {
    if (!searchCoreReady) {
      const coreRes = await fetchCached("search_core.json", builtAt);
      const rows = (await coreRes.json()) as SearchRow[];
      index.appendRows(rows);
      hotReady = true;
      searchCoreReady = true;
      wordIndexError = false;
      postStatus();
    }
    const extRes = await fetchCached("search_extended.json", builtAt, "low");
    const ext = (await extRes.json()) as SearchRow[];
    index.appendRows(ext);
    extendedReady = true;
    postStatus();
  } catch {
    if (!searchCoreReady) {
      wordIndexError = true;
    } else {
      extendedReady = true;
    }
    postStatus();
  } finally {
    wordTrackInFlight = false;
  }
}

function startWordTrack(builtAt: string): void {
  if (searchCoreReady && extendedReady) return;
  if (wordTrackInFlight) return;
  wordTrackInFlight = true;
  wordIndexError = false;
  postStatus();
  loadBinaryWordPipeline(builtAt)
    .then(() => {
      wordTrackInFlight = false;
    })
    .catch(() => {
      void loadJsonWordFallback(builtAt);
    });
}

function startCharTrack(builtAt: string): void {
  if (coreCharsReady || charTrackInFlight) return;
  charTrackInFlight = true;
  charIndexError = false;
  postStatus();
  fetchCached("core_chars.json", builtAt, "low")
    .then((res) => res.json() as Promise<Record<string, CharRecord>>)
    .then((cc) => {
      index.setCoreChars(cc);
      coreCharsReady = true;
      charIndexError = false;
      postStatus();
    })
    .catch(() => {
      charIndexError = true;
      postStatus();
    })
    .finally(() => {
      charTrackInFlight = false;
    });
}

function startInit(builtAt: string): void {
  if (initialized) {
    postStatus();
    return;
  }
  initialized = true;

  if (typeof caches !== "undefined") {
    void caches.delete("openhakka-search-v1").catch(() => {});
  }

  // Word track: 3-tier progressive binary (hot -> core -> extended), with JSON fallback
  startWordTrack(builtAt);

  // Char track: concurrent with word track, persisted in Cache API
  startCharTrack(builtAt);
}

workerSelf.addEventListener("message", (event: Event) => {
  const msg = (event as MessageEvent<IncomingMessage>).data;
  if (!msg) return;

  if (msg.type === "init") {
    startInit(msg.builtAt);
    return;
  }

  if (msg.type === "retry") {
    if (!searchCoreReady) startWordTrack(msg.builtAt);
    if (!coreCharsReady) startCharTrack(msg.builtAt);
    return;
  }

  if (msg.type === "search") {
    const { results, totalMatches, capped } = index.searchWithStats(msg.query, msg.filters);
    const sidebarChars = msg.includeSidebar
      ? index.computeSidebarChars(msg.query, results, msg.activeDialect ?? "huiyang")
      : [];
    workerSelf.postMessage({
      type: "searchResult",
      id: msg.id,
      results,
      sidebarChars,
      totalMatches,
      capped,
    });
    return;
  }

  if (msg.type === "getChar") {
    workerSelf.postMessage({
      type: "charResult",
      id: msg.id,
      ch: msg.ch,
      record: index.getChar(msg.ch),
    });
    return;
  }

  if (msg.type === "getCharReadings") {
    workerSelf.postMessage({
      type: "charReadingsResult",
      id: msg.id,
      readings: index.getCharReadings(msg.chars, msg.dialect),
    });
    return;
  }

  if (msg.type === "getHomophones") {
    workerSelf.postMessage({
      type: "homophonesResult",
      id: msg.id,
      homophones: index.getHomophones(msg.dialect, msg.readings, msg.excludeChar, msg.limit),
    });
  }
});
