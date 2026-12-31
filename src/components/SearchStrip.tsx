import { type FormEvent, useEffect, useRef, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import type { Manifest, NotationMode } from "../types";
import { prefetchChar, prefetchWord } from "../engine/dataLoader";
import { formatHppSequence } from "../engine/phonology";
import type { SearchResultItem } from "../engine/search";
import { searchClient, type SearchIndexStatus } from "../engine/searchClient";
import { useI18n } from "../i18n/messages";
import { AppLink } from "./AppLink";

export interface SearchStripTab {
  label: string;
  path: string;
  active: boolean;
}

interface SearchStripProps {
  initialValue?: string;
  onQuerySubmit: (q: string) => void;
  manifest: Manifest;
  searchStatus: SearchIndexStatus;
  activeDialect: string;
  notation: NotationMode;
  nlFuzzy: boolean;
  navigate: (path: string) => void;
  tabs?: SearchStripTab[];
}

export function SearchStrip(props: SearchStripProps) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState(props.initialValue ?? "");
  const [searchDraft, setSearchDraft] = useState(props.initialValue ?? "");
  const [composing, setComposing] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [suggestions, setSuggestions] = useState<SearchResultItem[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const reqIdRef = useRef(0);

  useEffect(() => {
    setDraft(props.initialValue ?? "");
    setSearchDraft(props.initialValue ?? "");
    setActiveIdx(-1);
  }, [props.initialValue]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onFocusOut = (e: FocusEvent) => {
      if (
        wrapRef.current &&
        e.relatedTarget instanceof Node &&
        !wrapRef.current.contains(e.relatedTarget)
      ) {
        setOpen(false);
      }
    };
    const wrapEl = wrapRef.current;
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    wrapEl?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      wrapEl?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  const huiyangMeta = props.manifest.dialects.find((d) => d.slug === "huiyang");

  useEffect(() => {
    const q = searchDraft.trim();
    if (!q || !open || composing) {
      reqIdRef.current += 1;
      setSuggestions([]);
      return;
    }
    const reqId = ++reqIdRef.current;
    const timer = window.setTimeout(() => {
      searchClient.search(q, { limit: 8 }).then((resp) => {
        if (reqId === reqIdRef.current) {
          setSuggestions(resp.results);
        }
      });
    }, 100);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    searchDraft,
    open,
    composing,
    props.searchStatus.hotReady,
    props.searchStatus.searchCoreReady,
    props.searchStatus.coreCharsReady,
    props.searchStatus.extendedReady,
  ]);

  useEffect(() => {
    if (!open || activeIdx < 0 || activeIdx >= suggestions.length) return;
    const item = suggestions[activeIdx];
    if (item.kind === "char") prefetchChar(item.headword);
    else prefetchWord(item.headword);
  }, [open, activeIdx, suggestions]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isComposingRef.current) return;
    if (open && activeIdx >= 0 && activeIdx < suggestions.length) {
      const picked = suggestions[activeIdx];
      setOpen(false);
      setActiveIdx(-1);
      props.navigate(
        picked.kind === "char"
          ? `/char/${encodeURIComponent(picked.headword)}`
          : `/word/${encodeURIComponent(picked.headword)}`,
      );
      return;
    }
    const q = draft.trim();
    setOpen(false);
    setActiveIdx(-1);
    props.onQuerySubmit(q);
  };

  const hasDropdownContent =
    !composing && open && searchDraft.trim().length > 0;
  const showListbox = hasDropdownContent && suggestions.length > 0;
  const showStatus =
    hasDropdownContent &&
    suggestions.length === 0 &&
    !props.searchStatus.wordIndexError;
  const showDropdown = showListbox;

  return (
    <div className="no-print lg:sticky lg:top-14 lg:z-20">
      <div className="flush-search-bar border-b border-paper-border bg-paper-elevated transition-[border-color,box-shadow] focus-within:border-seal focus-within:shadow-[inset_0_-1px_0_0_var(--accent-seal)]">
        <div ref={wrapRef} className="relative mx-auto max-w-[1160px] px-4 sm:px-6">
          <form
            onSubmit={handleSubmit}
            className="group flex h-[50px] items-center gap-3"
          >
            <Search className="h-4 w-4 shrink-0 text-ink-muted transition-colors group-focus-within:text-seal" />
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-expanded={showDropdown}
              aria-controls="ss-listbox"
              aria-autocomplete="list"
              value={draft}
              onFocus={() => setOpen(true)}
              onCompositionStart={() => {
                isComposingRef.current = true;
                setComposing(true);
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                setComposing(false);
                const val = e.currentTarget.value;
                setDraft(val);
                setSearchDraft(val);
                setOpen(true);
                setActiveIdx(-1);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setDraft(val);
                if (!isComposingRef.current && !(e.nativeEvent as InputEvent).isComposing) {
                  setSearchDraft(val);
                  setOpen(true);
                  setActiveIdx(-1);
                }
              }}
              onKeyDown={(e) => {
                if (isComposingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
                  return;
                }
                if (!open || suggestions.length === 0) return;
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIdx((i) => (i + 1) % suggestions.length);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                } else if (e.key === "Escape") {
                  setOpen(false);
                  setActiveIdx(-1);
                }
              }}
              aria-activedescendant={activeIdx >= 0 ? `ss-opt-${activeIdx}` : undefined}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchAriaLabel}
              className="w-full bg-transparent text-[15px] text-ink placeholder:text-ink-muted focus:outline-none"
            />
            {draft && (
              <button
                type="button"
                onClick={() => {
                  setDraft("");
                  setSearchDraft("");
                  setOpen(false);
                }}
                aria-label={t.clearSearchAria}
                className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full p-1.5 text-ink-muted hover:bg-paper-warm hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              aria-label={t.submitSearchAria}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-paper-warm hover:text-seal transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Instant-lookup dropdown */}
          {showStatus && (
            <div
              role="status"
              className="absolute left-4 right-4 top-[50px] z-40 max-w-[760px] overflow-hidden rounded-b-xl border border-t-0 border-paper-borderStrong bg-paper-elevated px-4 py-3 text-xs text-ink-muted shadow-card sm:left-6 sm:right-auto sm:w-full"
            >
              {!props.searchStatus.searchCoreReady
                ? t.loadingIndex
                : locale === "en"
                  ? "No instant matches — press Enter for full search."
                  : locale === "zh-Hans"
                    ? "无即时命中，按 Enter 检索全部结果。"
                    : "無即時命中，按 Enter 檢索全部結果。"}
            </div>
          )}
          {showListbox && (
            <div
              id="ss-listbox"
              role="listbox"
              className="absolute left-4 right-4 top-[50px] z-40 max-w-[760px] overflow-hidden rounded-b-xl border border-t-0 border-paper-borderStrong bg-paper-elevated shadow-card sm:left-6 sm:right-auto sm:w-full"
            >
              <div className="divide-y divide-paper-border/70">
                {suggestions.map((item, idx) => {
                  const pron = formatHppSequence(item.primaryHpp, props.notation, "huiyang", {
                    nlFuzzy: props.nlFuzzy,
                    toneValues: huiyangMeta?.toneValues,
                  });
                  const target =
                    item.kind === "char"
                      ? `/char/${encodeURIComponent(item.headword)}`
                      : `/word/${encodeURIComponent(item.headword)}`;
                  const isActive = idx === activeIdx;
                  return (
                    <AppLink
                      id={`ss-opt-${idx}`}
                      role="option"
                      aria-selected={isActive}
                      key={`${item.kind}:${item.headword}`}
                      to={target}
                      onNavigate={(p) => {
                        setOpen(false);
                        setActiveIdx(-1);
                        props.navigate(p);
                      }}
                      onMouseEnter={() => {
                        setActiveIdx(idx);
                        if (item.kind === "char") prefetchChar(item.headword);
                        else prefetchWord(item.headword);
                      }}
                      className={`flex w-full items-baseline justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        isActive ? "bg-paper" : "hover:bg-paper"
                      }`}
                    >
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <span className="font-serif text-[18px] font-medium text-ink shrink-0">
                          {item.headword}
                        </span>
                        {pron && (
                          <span className="font-ipa text-[13px] text-seal shrink-0">{pron}</span>
                        )}
                        {pron && props.activeDialect !== "huiyang" && (
                          <span className="shrink-0 rounded bg-paper-warm px-1 py-0.5 text-[11px] leading-none text-ink-muted">
                            {t.huiyangRefTag}
                          </span>
                        )}
                        {(item.zhSnippet || item.enSnippet) && (
                          <span className="truncate text-xs text-ink-secondary">
                            {locale !== "en" && !item.zhSnippet && item.enSnippet && (
                              <span className="mr-1.5 rounded bg-paper-warm px-1 py-0.5 font-mono text-[11px] text-ink-muted">
                                EN
                              </span>
                            )}
                            {locale === "en"
                              ? item.enSnippet || item.zhSnippet
                              : item.zhSnippet || item.enSnippet}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-ink-muted">
                        {item.kind === "char" ? t.typeChar : t.typeWord}
                      </span>
                    </AppLink>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Multi-character / entry tab strip (jyut.net style) */}
      {props.tabs && props.tabs.length > 0 && (
        <div className="border-b border-paper-border bg-paper/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1160px] items-center gap-1 overflow-x-auto px-4 sm:px-6">
            {props.tabs.map((tab) => (
              <AppLink
                key={tab.path}
                to={tab.path}
                onNavigate={props.navigate}
                aria-current={tab.active ? "page" : undefined}
                className={`inline-flex h-[42px] shrink-0 items-center border-b-2 px-4 font-serif text-[15px] transition-colors ${
                  tab.active
                    ? "border-seal font-semibold text-ink"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </AppLink>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
