import type { Locale, NotationMode } from "../types";

export interface SavedPrefs {
  activeDialect?: string;
  notation?: NotationMode;
  nlFuzzy?: boolean;
  locale?: Locale;
}

export interface SavedEntry {
  kind: "word" | "char";
  text: string;
}

const PREFS_KEY = "openhakka_prefs";
const RECENT_KEY = "openhakka_recent";
const BOOKMARKS_KEY = "openhakka_bookmarks";
const ANN_OVERRIDES_PREFIX = "openhakka_ann_overrides_";

const VALID_LOCALES = new Set<string>(["zh-Hant", "zh-Hans", "en"]);
const VALID_NOTATIONS = new Set<string>([
  "hpp",
  "hpp_diacritic",
  "toneless",
  "ipa",
  "ipa_narrow",
  "ipa_value",
  "ipa_chao",
  "gd",
  "hkilang",
]);

function safeGet(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, val: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, val);
  } catch {
    // ignore quota / private-mode errors
  }
}

function safeRemove(key: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function loadPrefs(): SavedPrefs {
  const raw = safeGet(PREFS_KEY);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const out: SavedPrefs = {};
    if (typeof obj.activeDialect === "string" && obj.activeDialect) {
      out.activeDialect = obj.activeDialect;
    }
    if (typeof obj.notation === "string" && VALID_NOTATIONS.has(obj.notation)) {
      out.notation = obj.notation as NotationMode;
    }
    if (typeof obj.nlFuzzy === "boolean") {
      out.nlFuzzy = obj.nlFuzzy;
    }
    if (typeof obj.locale === "string" && VALID_LOCALES.has(obj.locale)) {
      out.locale = obj.locale as Locale;
    }
    return out;
  } catch {
    return {};
  }
}

export function savePrefs(prefs: Required<SavedPrefs>): void {
  safeSet(PREFS_KEY, JSON.stringify(prefs));
}

function parseEntryList(raw: string | null): SavedEntry[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x): x is SavedEntry =>
          Boolean(x) &&
          typeof x === "object" &&
          (x.kind === "word" || x.kind === "char") &&
          typeof x.text === "string" &&
          x.text.length > 0,
      );
  } catch {
    return [];
  }
}

export function loadRecent(): SavedEntry[] {
  return parseEntryList(safeGet(RECENT_KEY)).slice(0, 8);
}

export function pushRecent(item: SavedEntry): SavedEntry[] {
  const prev = loadRecent();
  const next = [item, ...prev.filter((x) => !(x.kind === item.kind && x.text === item.text))].slice(0, 8);
  safeSet(RECENT_KEY, JSON.stringify(next));
  return next;
}

export function clearRecent(): SavedEntry[] {
  safeRemove(RECENT_KEY);
  return [];
}

export function loadBookmarks(): SavedEntry[] {
  return parseEntryList(safeGet(BOOKMARKS_KEY)).slice(0, 100);
}

export function toggleBookmark(item: SavedEntry): SavedEntry[] {
  const prev = loadBookmarks();
  const exists = prev.some((x) => x.kind === item.kind && x.text === item.text);
  const next = exists
    ? prev.filter((x) => !(x.kind === item.kind && x.text === item.text))
    : [item, ...prev].slice(0, 100);
  safeSet(BOOKMARKS_KEY, JSON.stringify(next));
  return next;
}

export function loadAnnotatorOverrides(dialectSlug: string): Record<string, string> {
  const raw = safeGet(ANN_OVERRIDES_PREFIX + dialectSlug);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof k === "string" && typeof v === "string" && v.trim()) out[k] = v.trim();
    }
    return out;
  } catch {
    return {};
  }
}

export function saveAnnotatorOverrides(dialectSlug: string, overrides: Record<string, string>): void {
  if (Object.keys(overrides).length === 0) {
    safeRemove(ANN_OVERRIDES_PREFIX + dialectSlug);
  } else {
    safeSet(ANN_OVERRIDES_PREFIX + dialectSlug, JSON.stringify(overrides));
  }
}

export interface SubmittedContribution {
  headword: string;
  issueNumber: number;
  issueUrl: string;
  submittedAt: string;
}

const SUBMITTED_KEY = "openhakka_submitted";
const MAX_SUBMITTED = 200;

export function loadSubmittedContributions(): Record<string, SubmittedContribution> {
  const raw = safeGet(SUBMITTED_KEY);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: Record<string, SubmittedContribution> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (
        v &&
        typeof v === "object" &&
        typeof (v as SubmittedContribution).headword === "string" &&
        typeof (v as SubmittedContribution).issueNumber === "number" &&
        typeof (v as SubmittedContribution).issueUrl === "string"
      ) {
        out[k] = v as SubmittedContribution;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordSubmittedContribution(
  item: SubmittedContribution,
): Record<string, SubmittedContribution> {
  const prev = loadSubmittedContributions();
  const next: Record<string, SubmittedContribution> = { ...prev, [item.headword]: item };
  const keys = Object.keys(next);
  if (keys.length > MAX_SUBMITTED) {
    const sorted = keys.sort((a, b) =>
      (next[b].submittedAt || "").localeCompare(next[a].submittedAt || ""),
    );
    const trimmed: Record<string, SubmittedContribution> = {};
    for (const k of sorted.slice(0, MAX_SUBMITTED)) {
      trimmed[k] = next[k];
    }
    safeSet(SUBMITTED_KEY, JSON.stringify(trimmed));
    return trimmed;
  }
  safeSet(SUBMITTED_KEY, JSON.stringify(next));
  return next;
}
