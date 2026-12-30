import type { CharRecord } from "../types";
import { loadCoreChars, loadSearchCore, loadSearchExtended } from "./dataLoader";
import {
  SearchIndex,
  type SearchFilters,
  type SearchResultItem,
  type SidebarCharPreview,
} from "./searchIndex";

export interface SearchIndexStatus {
  hotReady: boolean;
  searchCoreReady: boolean;
  coreCharsReady: boolean;
  extendedReady: boolean;
}

export interface SearchResponse {
  results: SearchResultItem[];
  sidebarChars: SidebarCharPreview[];
}

type WorkerOutgoing =
  | ({ type: "status" } & SearchIndexStatus)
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

class SearchClient {
  private worker: Worker | null = null;
  private fallbackIndex: SearchIndex | null = null;
  private initialized = false;
  private nextId = 1;

  private status: SearchIndexStatus = {
    hotReady: false,
    searchCoreReady: false,
    coreCharsReady: false,
    extendedReady: false,
  };
  private statusListeners = new Set<(status: SearchIndexStatus) => void>();
  private pendingSearch = new Map<number, (resp: SearchResponse) => void>();
  private pendingChar = new Map<number, (rec: CharRecord | null) => void>();
  private pendingCharReadings = new Map<number, (readings: Record<string, string[]>) => void>();
  private pendingHomophones = new Map<number, (homophones: Record<string, string[]>) => void>();
  private charCache = new Map<string, CharRecord | null>();

  private emitStatus(next: SearchIndexStatus): void {
    this.status = next;
    for (const cb of this.statusListeners) {
      cb(next);
    }
  }

  getStatus(): SearchIndexStatus {
    return this.status;
  }

  subscribeStatus(cb: (status: SearchIndexStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  init(builtAt: string): void {
    if (this.initialized) return;
    this.initialized = true;

    if (typeof Worker !== "undefined") {
      try {
        const w = new Worker(new URL("./search.worker.ts", import.meta.url), { type: "module" });
        w.addEventListener("message", (event: MessageEvent<WorkerOutgoing>) => {
          const msg = event.data;
          if (!msg) return;
          if (msg.type === "status") {
            this.emitStatus({
              hotReady: msg.hotReady,
              searchCoreReady: msg.searchCoreReady,
              coreCharsReady: msg.coreCharsReady,
              extendedReady: msg.extendedReady,
            });
          } else if (msg.type === "searchResult") {
            const resolve = this.pendingSearch.get(msg.id);
            if (resolve) {
              this.pendingSearch.delete(msg.id);
              resolve({ results: msg.results, sidebarChars: msg.sidebarChars });
            }
          } else if (msg.type === "charResult") {
            if (this.status.coreCharsReady) {
              this.charCache.set(msg.ch, msg.record);
            }
            const resolve = this.pendingChar.get(msg.id);
            if (resolve) {
              this.pendingChar.delete(msg.id);
              resolve(msg.record);
            }
          } else if (msg.type === "charReadingsResult") {
            const resolve = this.pendingCharReadings.get(msg.id);
            if (resolve) {
              this.pendingCharReadings.delete(msg.id);
              resolve(msg.readings);
            }
          } else if (msg.type === "homophonesResult") {
            const resolve = this.pendingHomophones.get(msg.id);
            if (resolve) {
              this.pendingHomophones.delete(msg.id);
              resolve(msg.homophones);
            }
          }
        });
        w.addEventListener("error", () => {
          if (this.worker === w) {
            this.worker = null;
            this.initFallback();
          }
        });
        this.worker = w;
        w.postMessage({ type: "init", builtAt });
        return;
      } catch {
        // Fall through to in-process fallback index
      }
    }

    this.initFallback();
  }

  private initFallback(): void {
    if (this.fallbackIndex) return;
    const index = new SearchIndex();
    this.fallbackIndex = index;

    loadSearchCore()
      .then((rows) => {
        index.appendRows(rows);
        this.emitStatus({ ...this.status, hotReady: true, searchCoreReady: true });
        loadSearchExtended()
          .then((ext) => {
            index.appendRows(ext);
            this.emitStatus({ ...this.status, extendedReady: true });
          })
          .catch(() => {
            this.emitStatus({ ...this.status, extendedReady: true });
          });
      })
      .catch(() => {
        this.emitStatus({
          ...this.status,
          hotReady: true,
          searchCoreReady: true,
          extendedReady: true,
        });
      });

    loadCoreChars()
      .then((cc) => {
        index.setCoreChars(cc);
        this.emitStatus({ ...this.status, coreCharsReady: true });
      })
      .catch(() => {
        this.emitStatus({ ...this.status, coreCharsReady: true });
      });
  }

  search(
    query: string,
    filters: SearchFilters = {},
    options?: { includeSidebar?: boolean; activeDialect?: string },
  ): Promise<SearchResponse> {
    if (!query.trim()) {
      return Promise.resolve({ results: [], sidebarChars: [] });
    }
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<SearchResponse>((resolve) => {
        this.pendingSearch.set(id, resolve);
        this.worker!.postMessage({
          type: "search",
          id,
          query,
          filters,
          includeSidebar: options?.includeSidebar ?? false,
          activeDialect: options?.activeDialect ?? "huiyang",
        });
      });
    }
    if (this.fallbackIndex) {
      const results = this.fallbackIndex.search(query, filters);
      const sidebarChars = options?.includeSidebar
        ? this.fallbackIndex.computeSidebarChars(query, results, options.activeDialect ?? "huiyang")
        : [];
      return Promise.resolve({ results, sidebarChars });
    }
    return Promise.resolve({ results: [], sidebarChars: [] });
  }

  getChar(ch: string): Promise<CharRecord | null> {
    if (!ch) return Promise.resolve(null);
    if (this.status.coreCharsReady && this.charCache.has(ch)) {
      return Promise.resolve(this.charCache.get(ch) ?? null);
    }
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<CharRecord | null>((resolve) => {
        this.pendingChar.set(id, resolve);
        this.worker!.postMessage({ type: "getChar", id, ch });
      });
    }
    const rec = this.fallbackIndex?.getChar(ch) ?? null;
    if (this.status.coreCharsReady) {
      this.charCache.set(ch, rec);
    }
    return Promise.resolve(rec);
  }

  getCharReadings(chars: string[], dialect: string): Promise<Record<string, string[]>> {
    if (chars.length === 0) return Promise.resolve({});
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<Record<string, string[]>>((resolve) => {
        this.pendingCharReadings.set(id, resolve);
        this.worker!.postMessage({ type: "getCharReadings", id, chars, dialect });
      });
    }
    return Promise.resolve(this.fallbackIndex?.getCharReadings(chars, dialect) ?? {});
  }

  getHomophones(
    dialect: string,
    readings: string[],
    excludeChar: string,
    limit = 28,
  ): Promise<Record<string, string[]>> {
    if (readings.length === 0) return Promise.resolve({});
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<Record<string, string[]>>((resolve) => {
        this.pendingHomophones.set(id, resolve);
        this.worker!.postMessage({ type: "getHomophones", id, dialect, readings, excludeChar, limit });
      });
    }
    return Promise.resolve(
      this.fallbackIndex?.getHomophones(dialect, readings, excludeChar, limit) ?? {},
    );
  }
}

export const searchClient = new SearchClient();
