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
  wordIndexError?: boolean;
  charIndexError?: boolean;
}

export interface SearchResponse {
  results: SearchResultItem[];
  sidebarChars: SidebarCharPreview[];
  totalMatches: number;
  capped: boolean;
}

type WorkerOutgoing =
  | ({ type: "status" } & SearchIndexStatus)
  | {
      type: "searchResult";
      id: number;
      results: SearchResultItem[];
      sidebarChars: SidebarCharPreview[];
      totalMatches?: number;
      capped?: boolean;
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
  private builtAt = "";
  private useCache = true;
  private nextId = 1;

  private status: SearchIndexStatus = {
    hotReady: false,
    searchCoreReady: false,
    coreCharsReady: false,
    extendedReady: false,
    wordIndexError: false,
    charIndexError: false,
  };
  private statusListeners = new Set<(status: SearchIndexStatus) => void>();
  private pendingSearch = new Map<
    number,
    {
      resolve: (resp: SearchResponse) => void;
      query: string;
      filters: SearchFilters;
      options?: { includeSidebar?: boolean; activeDialect?: string };
    }
  >();
  private pendingChar = new Map<
    number,
    { resolve: (rec: CharRecord | null) => void; ch: string }
  >();
  private pendingCharReadings = new Map<
    number,
    { resolve: (readings: Record<string, string[]>) => void; chars: string[]; dialect: string }
  >();
  private pendingHomophones = new Map<
    number,
    {
      resolve: (homophones: Record<string, string[]>) => void;
      dialect: string;
      readings: string[];
      excludeChar: string;
      limit: number;
    }
  >();
  private charCache = new Map<string, CharRecord | null>();

  private flushPendingFallback(): void {
    const idx = this.fallbackIndex;
    if (!idx) return;
    if (this.status.searchCoreReady) {
      for (const [id, req] of this.pendingSearch.entries()) {
        this.pendingSearch.delete(id);
        const { results, totalMatches, capped } = idx.searchWithStats(req.query, req.filters);
        const sidebarChars = req.options?.includeSidebar
          ? idx.computeSidebarChars(req.query, results, req.options.activeDialect ?? "huiyang")
          : [];
        req.resolve({ results, sidebarChars, totalMatches, capped });
      }
    }
    if (this.status.coreCharsReady) {
      for (const [id, req] of this.pendingChar.entries()) {
        this.pendingChar.delete(id);
        const rec = idx.getChar(req.ch);
        this.charCache.set(req.ch, rec);
        req.resolve(rec);
      }
      for (const [id, req] of this.pendingCharReadings.entries()) {
        this.pendingCharReadings.delete(id);
        req.resolve(idx.getCharReadings(req.chars, req.dialect));
      }
      for (const [id, req] of this.pendingHomophones.entries()) {
        this.pendingHomophones.delete(id);
        req.resolve(idx.getHomophones(req.dialect, req.readings, req.excludeChar, req.limit));
      }
    }
  }

  private emitStatus(next: SearchIndexStatus): void {
    this.status = next;
    if (this.fallbackIndex) {
      this.flushPendingFallback();
    }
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

  init(builtAt: string, options: { useCache?: boolean } = {}): void {
    if (this.initialized) return;
    this.initialized = true;
    this.builtAt = builtAt;
    this.useCache = options.useCache ?? true;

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
              wordIndexError: Boolean(msg.wordIndexError),
              charIndexError: Boolean(msg.charIndexError),
            });
          } else if (msg.type === "searchResult") {
            const pending = this.pendingSearch.get(msg.id);
            if (pending) {
              this.pendingSearch.delete(msg.id);
              pending.resolve({
                results: msg.results,
                sidebarChars: msg.sidebarChars,
                totalMatches: msg.totalMatches ?? msg.results.length,
                capped: msg.capped ?? false,
              });
            }
          } else if (msg.type === "charResult") {
            if (this.status.coreCharsReady) {
              this.charCache.set(msg.ch, msg.record);
            }
            const pending = this.pendingChar.get(msg.id);
            if (pending) {
              this.pendingChar.delete(msg.id);
              pending.resolve(msg.record);
            }
          } else if (msg.type === "charReadingsResult") {
            const pending = this.pendingCharReadings.get(msg.id);
            if (pending) {
              this.pendingCharReadings.delete(msg.id);
              pending.resolve(msg.readings);
            }
          } else if (msg.type === "homophonesResult") {
            const pending = this.pendingHomophones.get(msg.id);
            if (pending) {
              this.pendingHomophones.delete(msg.id);
              pending.resolve(msg.homophones);
            }
          }
        });
        w.addEventListener("error", () => {
          if (this.worker === w) {
            this.worker = null;
            this.initFallback();
            this.flushPendingFallback();
          }
        });
        this.worker = w;
        w.postMessage({ type: "init", builtAt, useCache: this.useCache });
        return;
      } catch {
        // Fall through to in-process fallback index
      }
    }

    this.initFallback();
  }

  retry(): void {
    if (this.worker) {
      this.emitStatus({
        ...this.status,
        wordIndexError: false,
        charIndexError: false,
      });
      this.worker.postMessage({ type: "retry", builtAt: this.builtAt, useCache: this.useCache });
      return;
    }
    this.loadFallbackTracks();
  }

  private initFallback(): void {
    if (this.fallbackIndex) return;
    this.fallbackIndex = new SearchIndex();
    this.loadFallbackTracks();
  }

  private loadFallbackTracks(): void {
    const index = this.fallbackIndex;
    if (!index) return;

    if (!this.status.searchCoreReady) {
      this.emitStatus({ ...this.status, wordIndexError: false });
      loadSearchCore()
        .then((rows) => {
          index.appendRows(rows);
          this.emitStatus({
            ...this.status,
            hotReady: true,
            searchCoreReady: true,
            wordIndexError: false,
          });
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
          this.emitStatus({ ...this.status, wordIndexError: true });
        });
    }

    if (!this.status.coreCharsReady) {
      this.emitStatus({ ...this.status, charIndexError: false });
      loadCoreChars()
        .then((cc) => {
          index.setCoreChars(cc);
          this.emitStatus({ ...this.status, coreCharsReady: true, charIndexError: false });
        })
        .catch(() => {
          this.emitStatus({ ...this.status, charIndexError: true });
        });
    }
  }

  search(
    query: string,
    filters: SearchFilters = {},
    options?: { includeSidebar?: boolean; activeDialect?: string },
  ): Promise<SearchResponse> {
    if (!query.trim()) {
      return Promise.resolve({ results: [], sidebarChars: [], totalMatches: 0, capped: false });
    }
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<SearchResponse>((resolve) => {
        this.pendingSearch.set(id, { resolve, query, filters, options });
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
      const { results, totalMatches, capped } = this.fallbackIndex.searchWithStats(query, filters);
      const sidebarChars = options?.includeSidebar
        ? this.fallbackIndex.computeSidebarChars(query, results, options.activeDialect ?? "huiyang")
        : [];
      return Promise.resolve({ results, sidebarChars, totalMatches, capped });
    }
    return Promise.resolve({ results: [], sidebarChars: [], totalMatches: 0, capped: false });
  }

  getChar(ch: string): Promise<CharRecord | null> {
    if (!ch) return Promise.resolve(null);
    if (this.status.coreCharsReady && this.charCache.has(ch)) {
      return Promise.resolve(this.charCache.get(ch) ?? null);
    }
    if (this.worker) {
      const id = this.nextId++;
      return new Promise<CharRecord | null>((resolve) => {
        this.pendingChar.set(id, { resolve, ch });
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
        this.pendingCharReadings.set(id, { resolve, chars, dialect });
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
        this.pendingHomophones.set(id, { resolve, dialect, readings, excludeChar, limit });
        this.worker!.postMessage({ type: "getHomophones", id, dialect, readings, excludeChar, limit });
      });
    }
    return Promise.resolve(
      this.fallbackIndex?.getHomophones(dialect, readings, excludeChar, limit) ?? {},
    );
  }
}

export const searchClient = new SearchClient();
