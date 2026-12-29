import type { CharRecord, SearchRow } from "../types";
import {
  SearchIndex,
  type SearchFilters,
  type SearchResultItem,
  type SidebarCharPreview,
} from "./searchIndex";

type IncomingMessage =
  | { type: "init"; builtAt: string }
  | {
      type: "search";
      id: number;
      query: string;
      filters: SearchFilters;
      includeSidebar?: boolean;
      activeDialect?: string;
    }
  | { type: "getChar"; id: number; ch: string };

type OutgoingMessage =
  | {
      type: "status";
      searchCoreReady: boolean;
      coreCharsReady: boolean;
      extendedReady: boolean;
    }
  | {
      type: "searchResult";
      id: number;
      results: SearchResultItem[];
      sidebarChars: SidebarCharPreview[];
    }
  | {
      type: "charResult";
      id: number;
      ch: string;
      record: CharRecord | null;
    };

const workerSelf = globalThis as unknown as {
  addEventListener: typeof globalThis.addEventListener;
  postMessage(message: OutgoingMessage): void;
};

const index = new SearchIndex();
let initialized = false;
let searchCoreReady = false;
let coreCharsReady = false;
let extendedReady = false;

function postStatus(): void {
  workerSelf.postMessage({
    type: "status",
    searchCoreReady,
    coreCharsReady,
    extendedReady,
  });
}

function fetchShard<T>(relPath: string, builtAt: string): Promise<T> {
  const qs = builtAt ? `?v=${encodeURIComponent(builtAt)}` : "";
  return fetch(`/data/${relPath}${qs}`).then((res) => {
    if (!res.ok) {
      throw new Error(`Failed to load /data/${relPath} (HTTP ${res.status})`);
    }
    return res.json() as Promise<T>;
  });
}

function startInit(builtAt: string): void {
  if (initialized) {
    postStatus();
    return;
  }
  initialized = true;

  fetchShard<SearchRow[]>("search_core.json", builtAt)
    .then((rows) => {
      index.appendRows(rows);
      searchCoreReady = true;
      postStatus();

      fetchShard<SearchRow[]>("search_extended.json", builtAt)
        .then((ext) => {
          index.appendRows(ext);
          extendedReady = true;
          postStatus();
        })
        .catch(() => {
          extendedReady = true;
          postStatus();
        });
    })
    .catch(() => {
      searchCoreReady = true;
      extendedReady = true;
      postStatus();
    });

  fetchShard<Record<string, CharRecord>>("core_chars.json", builtAt)
    .then((cc) => {
      index.setCoreChars(cc);
      coreCharsReady = true;
      postStatus();
    })
    .catch(() => {
      coreCharsReady = true;
      postStatus();
    });
}

workerSelf.addEventListener("message", (event: Event) => {
  const msg = (event as MessageEvent<IncomingMessage>).data;
  if (!msg) return;

  if (msg.type === "init") {
    startInit(msg.builtAt);
    return;
  }

  if (msg.type === "search") {
    const results = index.search(msg.query, msg.filters);
    const sidebarChars = msg.includeSidebar
      ? index.computeSidebarChars(msg.query, results, msg.activeDialect ?? "huiyang")
      : [];
    workerSelf.postMessage({
      type: "searchResult",
      id: msg.id,
      results,
      sidebarChars,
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
  }
});
