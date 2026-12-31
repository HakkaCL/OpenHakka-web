import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bookmark, ChevronRight, RefreshCw, Search, X } from "lucide-react";
import type {
  DialectMeta,
  Manifest,
  NotationMode,
} from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { useAnnounce } from "../engine/a11y";
import { prefetchChar, prefetchWord } from "../engine/dataLoader";
import { formatHppSequence } from "../engine/phonology";
import {
  drawRecommendationBatch,
  formatRecommendationItems,
  recordRecommendationBatch,
  type RecommendationItem,
} from "../engine/recommendations";
import { getHeroAutoSearchDelay } from "../engine/searchTriggers";
import type { MatchKind, SearchResultItem } from "../engine/search";
import { searchClient, type SearchIndexStatus } from "../engine/searchClient";
import type { SidebarCharPreview } from "../engine/searchIndex";
import type { SavedEntry } from "../engine/userStorage";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { GradeBadge } from "../components/GradeBadge";
import { AppLink } from "../components/AppLink";
import { btnClass, selectClass, underlineTabClass } from "../components/ui/controls";

interface Props {
  manifest: Manifest;
  searchStatus: SearchIndexStatus;
  activeDialect: string;
  notation: NotationMode;
  nlFuzzy: boolean;
  dark: boolean;
  initialQuery: string;
  homeResetSeq?: number;
  recent: SavedEntry[];
  onClearRecent: () => void;
  bookmarks: SavedEntry[];
  navigate: (path: string) => void;
  openContribute: (trigger: ContributionTrigger) => void;
}

const INITIAL_VISIBLE_COUNT = 25;

export function DictionaryPage(props: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [typeFilter, setTypeFilter] = useState<"all" | "word" | "char">("all");
  const [dialectFilter, setDialectFilter] = useState<string>("ALL");
  const [draft, setDraft] = useState(props.initialQuery);
  const [activeQuery, setActiveQuery] = useState(props.initialQuery);
  const [inWorkspace, setInWorkspace] = useState(() => Boolean(props.initialQuery.trim()));
  const inWorkspaceRef = useRef(inWorkspace);
  inWorkspaceRef.current = inWorkspace;
  const prevHomeResetSeqRef = useRef(props.homeResetSeq ?? 0);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [capped, setCapped] = useState(false);
  const [sidebarChars, setSidebarChars] = useState<SidebarCharPreview[]>([]);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [recDraw, setRecDraw] = useState(() =>
    drawRecommendationBatch(props.manifest.recommendPool, { commit: false }),
  );
  const recCommittedRef = useRef(false);
  useEffect(() => {
    if (recCommittedRef.current) return;
    recCommittedRef.current = true;
    recordRecommendationBatch(recDraw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const quickItems = useMemo(() => formatRecommendationItems(recDraw, locale), [recDraw, locale]);
  const handleShuffleRecs = () => {
    setRecDraw(drawRecommendationBatch(props.manifest.recommendPool));
    announce(
      locale === "en"
        ? "Updated suggested entries"
        : locale === "zh-Hans"
          ? "已换一批推荐词条"
          : "已換一批推薦詞條",
    );
  };
  const handleQuickItemClick = (item: RecommendationItem) => {
    if (item.kind === "word") {
      props.navigate(`/word/${encodeURIComponent(item.value)}`);
    } else if (item.kind === "char") {
      props.navigate(`/char/${encodeURIComponent(item.value)}`);
    } else {
      setDraft(item.value);
      commitQueryNow(item.value);
    }
  };
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const urlTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);

  const clearUrlTimer = () => {
    if (urlTimerRef.current !== null) {
      window.clearTimeout(urlTimerRef.current);
      urlTimerRef.current = null;
    }
  };

  const clearSearchTimer = () => {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
  };

  const syncUrlNow = (nextQuery: string, push = false) => {
    clearUrlTimer();
    const url = nextQuery.trim() ? `/?q=${encodeURIComponent(nextQuery)}` : "/";
    if (window.location.pathname + window.location.search !== url) {
      if (push) window.history.pushState({}, "", url);
      else window.history.replaceState({}, "", url);
    }
  };

  const scheduleUrlSync = (nextQuery: string, delayMs = 300) => {
    clearUrlTimer();
    urlTimerRef.current = window.setTimeout(() => {
      urlTimerRef.current = null;
      if (!isComposingRef.current) {
        syncUrlNow(nextQuery, false);
      }
    }, delayMs);
  };

  const enterWorkspaceWithQuery = (nextQuery: string, pushIfEntering = true) => {
    const trimmed = nextQuery.trim();
    const wasInWorkspace = inWorkspaceRef.current;
    if (!trimmed) {
      setActiveQuery("");
      syncUrlNow("", false);
      return;
    }
    inWorkspaceRef.current = true;
    setInWorkspace(true);
    setActiveQuery(nextQuery);
    syncUrlNow(nextQuery, pushIfEntering && !wasInWorkspace);
  };

  const exitWorkspace = () => {
    clearSearchTimer();
    clearUrlTimer();
    inWorkspaceRef.current = false;
    setInWorkspace(false);
    setDraft("");
    setActiveQuery("");
    setTypeFilter("all");
    setDialectFilter("ALL");
    syncUrlNow("", false);
  };

  const scheduleSearchQuery = (nextQuery: string) => {
    clearSearchTimer();
    if (!nextQuery.trim()) {
      if (inWorkspaceRef.current) {
        setActiveQuery("");
        syncUrlNow("", false);
      } else {
        clearUrlTimer();
        setActiveQuery("");
      }
      return;
    }
    if (inWorkspaceRef.current) {
      searchTimerRef.current = window.setTimeout(() => {
        searchTimerRef.current = null;
        if (!isComposingRef.current) {
          setActiveQuery(nextQuery);
        }
      }, 60);
      scheduleUrlSync(nextQuery, 300);
      return;
    }
    const delay = getHeroAutoSearchDelay(nextQuery);
    if (delay === null) {
      clearUrlTimer();
      return;
    }
    if (delay === 0) {
      if (!isComposingRef.current) {
        enterWorkspaceWithQuery(nextQuery, true);
      }
      return;
    }
    searchTimerRef.current = window.setTimeout(() => {
      searchTimerRef.current = null;
      if (!isComposingRef.current) {
        enterWorkspaceWithQuery(nextQuery, true);
      }
    }, delay);
  };

  const commitQueryNow = (nextQuery: string) => {
    clearSearchTimer();
    if (!nextQuery.trim()) {
      setActiveQuery("");
      syncUrlNow("", false);
      return;
    }
    enterWorkspaceWithQuery(nextQuery, true);
  };

  useEffect(() => {
    if (!isComposingRef.current) {
      clearSearchTimer();
      setDraft(props.initialQuery);
      setActiveQuery(props.initialQuery);
      if (props.initialQuery.trim()) {
        inWorkspaceRef.current = true;
        setInWorkspace(true);
      }
    }
  }, [props.initialQuery]);

  useEffect(() => {
    const seq = props.homeResetSeq ?? 0;
    if (seq !== prevHomeResetSeqRef.current) {
      prevHomeResetSeqRef.current = seq;
      exitWorkspace();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.homeResetSeq]);

  useEffect(
    () => () => {
      clearUrlTimer();
      clearSearchTimer();
    },
    [],
  );

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  const activeDialectMeta: DialectMeta | undefined = props.manifest.dialects.find(
    (d) => d.slug === props.activeDialect,
  );
  const activeDialectLabel = activeDialectMeta
    ? formatDialectName(activeDialectMeta, locale)
    : props.activeDialect;

  const dialectBit = useMemo(() => {
    if (dialectFilter === "ALL") return null;
    const idx = props.manifest.dialects.findIndex((d) => d.slug === dialectFilter);
    return idx >= 0 ? 1 << idx : null;
  }, [dialectFilter, props.manifest.dialects]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, [activeQuery, dialectBit, typeFilter]);

  const hasActiveFilters = typeFilter !== "all" || dialectFilter !== "ALL";
  const isReadyForCurrentType =
    typeFilter === "char" ? props.searchStatus.coreCharsReady : props.searchStatus.searchCoreReady;
  const currentIndexError =
    typeFilter === "char" ? Boolean(props.searchStatus.charIndexError) : Boolean(props.searchStatus.wordIndexError);
  const resetFilters = () => {
    setTypeFilter("all");
    setDialectFilter("ALL");
  };
  const resetFiltersLabel =
    locale === "en" ? "Reset filters" : locale === "zh-Hans" ? "重置筛选" : "重置篩選";
  const activeFilterDialectMeta =
    dialectFilter !== "ALL"
      ? props.manifest.dialects.find((d) => d.slug === dialectFilter)
      : undefined;

  useEffect(() => {
    const q = activeQuery.trim();
    if (!q) {
      reqIdRef.current += 1;
      setResults([]);
      setTotalMatches(0);
      setCapped(false);
      setSidebarChars([]);
      return;
    }
    const reqId = ++reqIdRef.current;
    searchClient
      .search(
        q,
        { dialectBit, grade: "ALL", type: typeFilter, limit: 80 },
        { includeSidebar: true, activeDialect: props.activeDialect },
      )
      .then((resp) => {
        if (reqId === reqIdRef.current) {
          setResults(resp.results);
          setTotalMatches(resp.totalMatches);
          setCapped(resp.capped);
          setSidebarChars(resp.sidebarChars);
          if (isReadyForCurrentType) {
            announce(
              resp.capped
                ? t.resultsCountCapped(resp.results.length, resp.totalMatches)
                : t.resultsCount(resp.results.length),
            );
          }
        }
      });
  }, [
    activeQuery,
    dialectBit,
    typeFilter,
    props.activeDialect,
    props.searchStatus.hotReady,
    props.searchStatus.searchCoreReady,
    props.searchStatus.coreCharsReady,
    props.searchStatus.extendedReady,
    isReadyForCurrentType,
    announce,
    t,
  ]);

  const wordResults = useMemo(
    () => (typeFilter === "char" ? [] : results.filter((r) => r.kind === "word")),
    [results, typeFilter],
  );

  useEffect(() => {
    if (wordResults.length > 0) {
      prefetchWord(wordResults[0].headword);
    }
  }, [wordResults]);

  const matchLabel = (kind: MatchKind) => {
    switch (kind) {
      case "exact":
        return t.matchExact;
      case "prefix":
        return t.matchPrefix;
      case "contains":
        return t.matchContains;
      case "mandarin":
        return t.matchMandarin;
      case "english":
        return t.matchEnglish;
      case "pinyin":
        return t.matchPinyin;
      case "fuzzy":
        return t.matchFuzzy;
    }
  };

  const huiyangMeta = props.manifest.dialects.find((d) => d.slug === "huiyang");
  const formatPronForDialect = (hpp: string, dialectSlug: string) => {
    const dm = props.manifest.dialects.find((d) => d.slug === dialectSlug) ?? huiyangMeta;
    return formatHppSequence(hpp, props.notation, dm?.slug ?? "huiyang", {
      nlFuzzy: props.nlFuzzy,
      toneValues: dm?.toneValues,
    });
  };
  const resultReadingInfo = (item: SearchResultItem) => {
    const matchedDialect =
      dialectFilter !== "ALL" && (item.dialectMask & (dialectBit ?? 0)) !== 0
        ? dialectFilter
        : "huiyang";
    const matchedReadings = item.charReadings?.[matchedDialect];
    const fallbackReadings =
      item.kind === "char" ? item.charReadings?.huiyang : undefined;
    const dialect = matchedReadings?.length
      ? matchedDialect
      : fallbackReadings?.length
        ? "huiyang"
        : matchedDialect;
    const readings =
      matchedReadings ??
      fallbackReadings ??
      (item.primaryHpp ? [item.primaryHpp] : []);
    const readingMc = item.charReadingMc?.[dialect] ?? [];
    return { dialect, readings, readingMc };
  };
  const formatResultPron = (item: SearchResultItem) => {
    const { dialect, readings } = resultReadingInfo(item);
    return readings.map((hpp) => formatPronForDialect(hpp, dialect)).join(" · ");
  };
  const formatResultPronTitle = (item: SearchResultItem) => {
    const { dialect, readings, readingMc } = resultReadingInfo(item);
    if (!readingMc.some(Boolean)) return undefined;
    return readings
      .map((hpp, index) => {
        const display = formatPronForDialect(hpp, dialect);
        return readingMc[index] ? `${readingMc[index]} → ${display}` : display;
      })
      .join(" · ");
  };

  const hasActiveQuery = activeQuery.trim().length > 0;
  const primaryList = typeFilter === "char" ? [] : wordResults;
  const visiblePrimaryList = primaryList.slice(0, visibleCount);
  const visibleCharResults = results.slice(0, visibleCount);

  const renderQuickItem = (item: RecommendationItem, keyPrefix: string, idx: number, isWorkspace: boolean) => {
    const baseCls = `underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal ${
      item.kind === "query"
        ? "inline-flex items-center text-ink-secondary"
        : isWorkspace
          ? "font-serif text-[15px] text-ink-secondary"
          : "font-serif text-[14px] text-ink-secondary"
    }`;
    if (item.kind === "query") {
      return (
        <button
          key={`${keyPrefix}:${item.kind}:${item.value}:${idx}`}
          type="button"
          onClick={() => handleQuickItemClick(item)}
          aria-label={
            locale === "en"
              ? `Search ${item.label}`
              : locale === "zh-Hans"
                ? `搜索 ${item.label}`
                : `搜尋 ${item.label}`
          }
          className={baseCls}
        >
          <Search className="mr-1 h-3 w-3 shrink-0 opacity-65" />
          <span>{item.label}</span>
        </button>
      );
    }
    const href =
      item.kind === "char"
        ? `/char/${encodeURIComponent(item.value)}`
        : `/word/${encodeURIComponent(item.value)}`;
    return (
      <AppLink
        key={`${keyPrefix}:${item.kind}:${item.value}:${idx}`}
        to={href}
        onNavigate={props.navigate}
        onMouseEnter={() => {
          if (item.kind === "word") prefetchWord(item.value);
          else prefetchChar(item.value);
        }}
        onFocus={() => {
          if (item.kind === "word") prefetchWord(item.value);
          else prefetchChar(item.value);
        }}
        aria-label={
          locale === "en"
            ? `Open entry ${item.label}`
            : locale === "zh-Hans"
              ? `查看词条 ${item.label}`
              : `檢視詞條 ${item.label}`
        }
        className={baseCls}
      >
        {item.label}
      </AppLink>
    );
  };

  return (
    <div
      className={`flex flex-1 flex-col transition-colors duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
        inWorkspace ? "bg-paper-elevated" : ""
      }`}
    >
      {/* Shared search header container so <input> stays mounted across hero/workspace transitions */}
      <div
        className={`transition-[background-color,border-color,box-shadow] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
          inWorkspace
            ? "flush-search-bar lg:sticky lg:top-14 lg:z-20 border-b border-paper-border bg-paper-elevated focus-within:border-seal focus-within:shadow-[inset_0_-1px_0_0_var(--accent-seal)]"
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <div
          className={`mx-auto w-full px-4 sm:px-6 transition-[max-width] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
            inWorkspace ? "max-w-[1140px]" : "max-w-[740px]"
          }`}
        >
          {/* Collapsible Hero Upper Region (Logo + H1 + counts + optical vertical offset) */}
          <div
            inert={inWorkspace}
            aria-hidden={inWorkspace}
            className={`grid transition-[grid-template-rows,opacity] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
              inWorkspace ? "grid-rows-[0fr] opacity-0 pointer-events-none" : "grid-rows-[1fr] opacity-100"
            }`}
          >
            <div className="overflow-hidden">
              <div
                className={`pb-5 pt-[clamp(24px,15dvh,148px)] text-center sm:pb-7 transition-transform duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
                  inWorkspace ? "-translate-y-4" : "translate-y-0"
                }`}
              >
                <img
                  src={props.dark ? "/hakkacl-symbol-on-dark.svg" : "/hakkacl-symbol-color.svg"}
                  alt="HakkaCL"
                  width={48}
                  height={48}
                  className="mx-auto h-10 w-10 sm:h-12 sm:w-12"
                />
                <h1 className="mt-3 font-serif text-3xl font-semibold leading-[1.15] tracking-tight text-ink text-balance sm:mt-4 sm:text-[42px]">
                  {t.siteTitle}
                </h1>
                <p className="mt-2 font-mono text-[13px] text-ink-muted">
                  {locale === "en"
                    ? `${props.manifest.counts.words.toLocaleString()} words · ${props.manifest.counts.chars.toLocaleString()} chars · ${props.manifest.counts.cldfVarieties} varieties`
                    : locale === "zh-Hans"
                      ? `${props.manifest.counts.words.toLocaleString()} 词条 · ${props.manifest.counts.chars.toLocaleString()} 单字 · ${props.manifest.counts.cldfVarieties} 方言点`
                      : `${props.manifest.counts.words.toLocaleString()} 詞條 · ${props.manifest.counts.chars.toLocaleString()} 單字 · ${props.manifest.counts.cldfVarieties} 方言點`}
                </p>
              </div>
            </div>
          </div>

          {/* Persistent omnibox / docked workspace search form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isComposingRef.current) {
                commitQueryNow(draft);
              }
            }}
            className={
              inWorkspace
                ? "group flex h-[54px] items-center gap-3 rounded-none border-b border-transparent bg-transparent px-0 shadow-none transition-[border-color,box-shadow] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0"
                : "hero-search-line group flex h-[54px] items-center gap-3 rounded-none border-b border-paper-control bg-transparent px-0 transition-[border-color,box-shadow] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-ink-secondary focus-within:border-seal focus-within:shadow-[inset_0_-1px_0_0_var(--accent-seal)] motion-reduce:duration-0"
            }
          >
            <div className="flex w-full items-center gap-3">
              <Search
                className={`shrink-0 text-ink-muted transition-[width,height,color] duration-[460ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:text-seal motion-reduce:duration-0 ${
                  inWorkspace ? "h-4 w-4" : "h-[18px] w-[18px]"
                }`}
              />
              <input
                ref={searchInputRef}
                type="search"
                value={draft}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                  clearUrlTimer();
                  clearSearchTimer();
                }}
                onCompositionEnd={(e) => {
                  isComposingRef.current = false;
                  const val = e.currentTarget.value;
                  setDraft(val);
                  scheduleSearchQuery(val);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft(val);
                  if (isComposingRef.current || (e.nativeEvent as InputEvent).isComposing) {
                    clearUrlTimer();
                    clearSearchTimer();
                    return;
                  }
                  scheduleSearchQuery(val);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    if (draft.trim()) {
                      e.preventDefault();
                      setDraft("");
                      clearSearchTimer();
                      clearUrlTimer();
                      setActiveQuery("");
                      if (inWorkspaceRef.current) syncUrlNow("", false);
                    } else if (inWorkspace) {
                      e.preventDefault();
                      exitWorkspace();
                    }
                  }
                }}
                placeholder={t.searchPlaceholder}
                className={
                  inWorkspace
                    ? "w-full bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus:outline-none"
                    : "w-full bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus:outline-none sm:text-[17px]"
                }
                aria-label={t.searchAriaLabel}
              />
              {draft.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft("");
                    clearSearchTimer();
                    clearUrlTimer();
                    setActiveQuery("");
                    if (inWorkspaceRef.current) syncUrlNow("", false);
                    searchInputRef.current?.focus();
                  }}
                  aria-label={t.clearSearchAria}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md p-1.5 text-ink-muted hover:bg-paper-warm hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {draft.trim().length > 0 && (
                <button
                  type="submit"
                  aria-label={t.submitSearchAria}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-paper-warm hover:text-seal"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              {!inWorkspace && !draft.trim() && (
                <span className="hidden sm:inline-block shrink-0 rounded bg-paper-warm px-2 py-1 text-[11px] font-medium leading-none text-ink-secondary">
                  {activeDialectLabel}
                </span>
              )}
            </div>
          </form>

          {/* Collapsible Hero Lower Region (Quick-try + bookmarks/recent) */}
          <div
            inert={inWorkspace}
            aria-hidden={inWorkspace}
            className={`grid transition-[grid-template-rows,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0 ${
              inWorkspace ? "grid-rows-[0fr] opacity-0 pointer-events-none" : "grid-rows-[1fr] opacity-100"
            }`}
          >
            <div className="overflow-hidden">
              <div className="pb-6 pt-3 text-center sm:pb-8 sm:pt-4">
                {/* Rotating quality-scored quick-try links (clean gap spacing — zero orphan wrap dots) */}
                <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-[13px] text-ink-muted">
                  <span>{t.quickTryLabel}</span>
                  {quickItems.map((item, idx) => renderQuickItem(item, "hero", idx, false))}
                  <button
                    type="button"
                    onClick={handleShuffleRecs}
                    aria-label={t.shuffleQuickTryAria}
                    title={t.shuffleQuickTryAria}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] text-ink-muted transition-colors hover:bg-paper-warm hover:text-seal"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{t.shuffleLabel}</span>
                  </button>
                </div>

                {/* Quiet saved bookmarks & recent history strip (hidden on first visit) */}
                {(props.bookmarks.length > 0 || props.recent.length > 0) && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12px] text-ink-muted">
                    {props.bookmarks.length > 0 && (
                      <div className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                          <Bookmark className="h-3 w-3 text-seal" />
                          {t.bookmarksLabel}
                        </span>
                        {props.bookmarks.slice(0, 6).map((b) => (
                          <AppLink
                            key={`bm-${b.kind}-${b.text}`}
                            to={
                              b.kind === "char"
                                ? `/char/${encodeURIComponent(b.text)}`
                                : `/word/${encodeURIComponent(b.text)}`
                            }
                            onNavigate={props.navigate}
                            className="font-serif text-[13px] text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                          >
                            {b.text}
                          </AppLink>
                        ))}
                      </div>
                    )}
                    {props.recent.length > 0 && (
                      <div className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                        <span>{t.recentLabel}</span>
                        {props.recent.slice(0, 6).map((r) => (
                          <AppLink
                            key={`rc-${r.kind}-${r.text}`}
                            to={
                              r.kind === "char"
                                ? `/char/${encodeURIComponent(r.text)}`
                                : `/word/${encodeURIComponent(r.text)}`
                            }
                            onNavigate={props.navigate}
                            className="font-serif text-[13px] text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                          >
                            {r.text}
                          </AppLink>
                        ))}
                        <button
                          type="button"
                          onClick={props.onClearRecent}
                          className="ml-1 text-[11px] text-ink-muted hover:text-seal transition-colors"
                        >
                          {t.clearLabel}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {inWorkspace && !hasActiveQuery && (
        /* Calm Sticky Empty Search Workspace (when user clears the search box) */
        <section className="mx-auto max-w-[1140px] px-4 py-8 sm:px-6 animate-workspace-in space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[14px] text-ink-muted">
              <span>{t.quickTryLabel}</span>
              {quickItems.map((item, idx) => renderQuickItem(item, "ws", idx, true))}
              <button
                type="button"
                onClick={handleShuffleRecs}
                aria-label={t.shuffleQuickTryAria}
                title={t.shuffleQuickTryAria}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[12px] text-ink-muted transition-colors hover:bg-paper-warm hover:text-seal"
              >
                <RefreshCw className="h-3 w-3" />
                <span>{t.shuffleLabel}</span>
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-6 items-center gap-1 rounded border border-seal/35 bg-seal-soft px-2 text-[11px] font-medium leading-none text-seal hover:bg-seal hover:text-seal-on transition-colors"
                >
                  <span>
                    {[
                      typeFilter !== "all" ? (typeFilter === "word" ? t.typeWord : t.typeChar) : "",
                      activeFilterDialectMeta ? formatDialectName(activeFilterDialectMeta, locale) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={exitWorkspace}
              className="shrink-0 text-xs text-ink-muted underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
            >
              {t.backToHomeLabel}
            </button>
          </div>

          {(props.bookmarks.length > 0 || props.recent.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-paper-border/70 pt-5 text-[13px] text-ink-muted">
              {props.bookmarks.length > 0 && (
                <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="inline-flex items-center gap-1">
                    <Bookmark className="h-3.5 w-3.5 text-seal" />
                    {t.bookmarksLabel}
                  </span>
                  {props.bookmarks.slice(0, 8).map((b) => (
                    <AppLink
                      key={`ws-bm-${b.kind}-${b.text}`}
                      to={
                        b.kind === "char"
                          ? `/char/${encodeURIComponent(b.text)}`
                          : `/word/${encodeURIComponent(b.text)}`
                      }
                      onNavigate={props.navigate}
                      className="font-serif text-[14px] text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                    >
                      {b.text}
                    </AppLink>
                  ))}
                </div>
              )}
              {props.recent.length > 0 && (
                <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span>{t.recentLabel}</span>
                  {props.recent.slice(0, 8).map((r) => (
                    <AppLink
                      key={`ws-rc-${r.kind}-${r.text}`}
                      to={
                        r.kind === "char"
                          ? `/char/${encodeURIComponent(r.text)}`
                          : `/word/${encodeURIComponent(r.text)}`
                      }
                      onNavigate={props.navigate}
                      className="font-serif text-[14px] text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                    >
                      {r.text}
                    </AppLink>
                  ))}
                  <button
                    type="button"
                    onClick={props.onClearRecent}
                    className="ml-1 text-[11px] text-ink-muted hover:text-seal transition-colors"
                  >
                    {t.clearLabel}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {inWorkspace && hasActiveQuery && (
        /* Search Results View — Jisho.org 2:1 Borderless Split */
        <div className="animate-workspace-in">
          {/* Single clean Zero-Box editorial facet bar */}
          <div className="border-b border-paper-border bg-paper/65">
        <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-5">
            {/* Zero-Box underline tabs for type */}
            <div className="inline-flex items-stretch gap-5">
              {(["all", "word", "char"] as const).map((tp) => {
                const active = typeFilter === tp;
                const label = tp === "all" ? t.typeAll : tp === "word" ? t.typeWord : t.typeChar;
                return (
                  <button
                    key={tp}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypeFilter(tp)}
                    className={underlineTabClass(active, "bar")}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Dialect filter */}
            <select
              value={dialectFilter}
              onChange={(e) => setDialectFilter(e.target.value)}
              aria-label={t.filterDialectAria}
              className={`${selectClass("md")} my-1`}
            >
              <option value="ALL">
                {locale === "en" ? "All dialects" : locale === "zh-Hans" ? "全部方言" : "全部方言"}
              </option>
              {props.manifest.dialects.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {formatDialectName(d, locale)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-ink-muted">
            <span className="font-medium text-ink-secondary">
              {!isReadyForCurrentType && results.length === 0
                ? t.loadingIndex
                : capped
                  ? t.resultsCountCapped(results.length, totalMatches)
                  : typeFilter === "all" && results.length !== primaryList.length
                    ? locale === "en"
                      ? `${results.length} results (${primaryList.length} words · ${results.length - primaryList.length} chars)`
                      : locale === "zh-Hans"
                        ? `找到 ${results.length} 笔（${primaryList.length} 词 · ${results.length - primaryList.length} 字）`
                        : `找到 ${results.length} 筆（${primaryList.length} 詞 · ${results.length - primaryList.length} 字）`
                    : t.resultsCount(results.length)}
            </span>
            {!props.searchStatus.extendedReady && (
              <span className="rounded bg-paper-warm px-2 py-0.5 text-[11px] leading-none text-ink-muted">
                {t.loadingExtended}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Jisho-style 2:1 Borderless Split (single centered column for char-only filter) */}
      <div
        className={`mx-auto grid items-start gap-10 px-4 py-8 sm:px-6 ${
          typeFilter === "char"
            ? "max-w-[820px]"
            : "max-w-[1140px] lg:grid-cols-[2fr_1fr]"
        }`}
      >
        {/* Left column: Words (2/3) */}
        <section className="min-w-0">
          <div className="flex items-baseline justify-between border-b border-paper-border pb-2">
            <h2 className="font-serif text-[17px] font-semibold text-ink">
              {typeFilter === "char" ? t.charsSidebarTitle : t.wordsColumnTitle}
              <span className="ml-2 font-sans text-xs font-normal text-ink-muted">
                — {typeFilter === "char" ? results.length : primaryList.length}
                {capped &&
                  (locale === "en"
                    ? ` (within top ${results.length})`
                    : locale === "zh-Hans"
                      ? `（前 ${results.length} 笔内）`
                      : `（前 ${results.length} 筆內）`)}
              </span>
            </h2>
            {dialectFilter === "ALL" && props.activeDialect !== "huiyang" && (
              <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] leading-none text-ink-muted">
                {t.huiyangRefTag}
              </span>
            )}
          </div>

          {results.length === 0 ? (
            currentIndexError ? (
              <div role="alert" className="my-10 space-y-3 rounded-lg border border-seal/30 bg-seal-soft p-6 text-center text-sm text-seal">
                <p className="font-medium">{t.loadErrorLabel}</p>
                <button
                  type="button"
                  onClick={() => searchClient.retry()}
                  className={btnClass("primary", "lg")}
                >
                  {t.retryLabel}
                </button>
              </div>
            ) : !isReadyForCurrentType || (typeFilter !== "char" && !props.searchStatus.extendedReady) ? (
              <div className="py-16 text-center text-sm text-ink-muted">
                {!isReadyForCurrentType ? t.loadingIndex : t.loadingExtended}
              </div>
            ) : hasActiveFilters ? (
              <div className="py-16 text-center space-y-4">
                <p className="text-sm text-ink-secondary">
                  {locale === "en"
                    ? "No matches under the selected dialect or entry-type filter."
                    : locale === "zh-Hans"
                      ? "当前方言或词类筛选下无匹配结果。"
                      : "目前方言或詞類篩選下無匹配結果。"}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className={btnClass("primary", "lg")}
                  >
                    {resetFiltersLabel}
                  </button>
                  {activeQuery.trim() && (
                    <button
                      type="button"
                      onClick={() =>
                        props.openContribute({
                          mode: "new-word",
                          headword: activeQuery.trim(),
                          dialect: props.activeDialect,
                        })
                      }
                      className={btnClass("secondary", "lg")}
                    >
                      {locale === "en"
                        ? `Contribute "${activeQuery.trim()}"`
                        : locale === "zh-Hans"
                          ? `贡献新词「${activeQuery.trim()}」`
                          : `貢獻新詞「${activeQuery.trim()}」`}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-16 text-center space-y-4">
                <p className="text-sm text-ink-secondary">{t.noResults}</p>
                {activeQuery.trim() && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        props.openContribute({
                          mode: "new-word",
                          headword: activeQuery.trim(),
                          dialect: props.activeDialect,
                        })
                      }
                      className={btnClass("sealSoft", "lg")}
                    >
                      {locale === "en"
                        ? `Missing "${activeQuery.trim()}"? Contribute it →`
                        : locale === "zh-Hans"
                          ? `词典尚未收录「${activeQuery.trim()}」？立即贡献新词 →`
                          : `詞典尚未收錄「${activeQuery.trim()}」？立即貢獻新詞 →`}
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-3 text-xs text-ink-muted">
                  {quickItems.slice(0, 5).map((item, idx) => renderQuickItem(item, "empty", idx, false))}
                </div>
              </div>
            )
          ) : typeFilter === "char" ? (
            <div>
              <div className="divide-y divide-paper-border">
                {visibleCharResults.map((item) => (
                  <AppLink
                    key={`char:${item.headword}`}
                    to={`/char/${encodeURIComponent(item.headword)}`}
                    onNavigate={props.navigate}
                    onMouseEnter={() => prefetchChar(item.headword)}
                    onFocus={() => prefetchChar(item.headword)}
                    className="group -mx-3 grid w-[calc(100%+24px)] gap-3 rounded-lg px-3 py-4 text-left transition-colors hover:bg-paper sm:grid-cols-[150px_1fr]"
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="font-serif text-4xl font-normal text-ink transition-colors group-hover:text-seal">
                        {item.headword}
                      </span>
                      <span
                        className="font-ipa text-[13px] text-seal"
                        title={formatResultPronTitle(item)}
                      >
                        {formatResultPron(item)}
                      </span>
                    </div>
                    <div className="min-w-0 space-y-1">
                      {(item.match === "mandarin" || item.match === "english" || item.match === "pinyin" || item.match === "fuzzy") && (
                        <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                          <GradeBadge grade={item.grade} compact />
                          <span>{matchLabel(item.match)}</span>
                        </div>
                      )}
                      <p className="text-[14px] text-ink-secondary">
                        {locale === "en" ? item.enSnippet || item.zhSnippet : item.zhSnippet || item.enSnippet}
                      </p>
                    </div>
                  </AppLink>
                ))}
              </div>
              {results.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + INITIAL_VISIBLE_COUNT)}
                  className={`${btnClass("subtle", "lg")} mt-4 w-full`}
                >
                  {locale === "en"
                    ? `Show more (${results.length - visibleCount})`
                    : locale === "zh-Hans"
                      ? `显示更多结果（剩余 ${results.length - visibleCount} 笔）`
                      : `顯示更多結果（尚餘 ${results.length - visibleCount} 筆）`}
                </button>
              )}
            </div>
          ) : primaryList.length === 0 ? (
            <div className="py-12 text-sm text-ink-muted">
              {locale === "en"
                ? "No multi-character word matches — see matching characters on the right."
                : locale === "zh-Hans"
                  ? "无多字词汇命中，请见右侧相关单字。"
                  : "無多字詞彙命中，請見右側相關單字。"}
            </div>
          ) : (
            <div>
              <div className="divide-y divide-paper-border">
                {visiblePrimaryList.map((item) => (
                  <AppLink
                    key={`word:${item.headword}`}
                    to={`/word/${encodeURIComponent(item.headword)}`}
                    onNavigate={props.navigate}
                    onMouseEnter={() => prefetchWord(item.headword)}
                    onFocus={() => prefetchWord(item.headword)}
                    className="group -mx-3 grid w-[calc(100%+24px)] gap-3 rounded-lg px-3 py-4 text-left transition-colors hover:bg-paper sm:grid-cols-[190px_1fr]"
                  >
                  {/* Left rail: reading above headword (Jisho ruby-aligned stack) */}
                  <div className="min-w-0 space-y-0.5">
                    {item.primaryHpp && (
                      <div className="truncate font-ipa text-[13px] text-seal">
                        {formatResultPron(item)}
                      </div>
                    )}
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-serif text-[24px] font-medium leading-tight text-ink transition-colors group-hover:text-seal">
                        {item.headword}
                      </span>
                      {item.simp && item.simp !== item.headword && (
                        <span className="text-xs text-ink-muted">
                          {locale === "en"
                            ? "(Simp.: "
                            : `（${locale === "zh-Hans" ? "简" : "簡"}：`}
                          <span lang="zh-Hans">{item.simp}</span>
                          {locale === "en" ? ")" : "）"}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-0.5 font-mono text-[11px] text-ink-muted">
                      <GradeBadge grade={item.grade} compact />
                      <span>
                        {item.dialectCount} {locale === "en" ? "dialects" : "腔"}
                      </span>
                    </div>
                  </div>

                  {/* Right rail: optional reverse-lookup tag + gloss */}
                  <div className="flex min-w-0 flex-col justify-between gap-1.5">
                    <div className="space-y-1">
                      {(item.match === "mandarin" || item.match === "english" || item.match === "pinyin" || item.match === "fuzzy") && (
                        <div className="text-[11px] font-medium text-ink-muted">
                          {matchLabel(item.match)}
                        </div>
                      )}
                      {(item.zhSnippet || item.enSnippet) && (
                        <div className="space-y-0.5">
                          {locale !== "en" && item.zhSnippet && (
                            <p className="text-[15px] leading-snug text-ink">{item.zhSnippet}</p>
                          )}
                          {item.enSnippet && (
                            <p className="text-[13px] leading-snug text-ink-secondary">
                              {locale !== "en" && !item.zhSnippet && (
                                <span className="mr-1.5 rounded bg-paper-warm px-1 py-0.5 font-mono text-[11px] text-ink-muted">
                                  EN
                                </span>
                              )}
                              {item.enSnippet}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end text-[11px] text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      <span className="inline-flex items-center gap-0.5 text-seal">
                        {t.detailsLabel}
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </AppLink>
              ))}
              </div>
              {primaryList.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + INITIAL_VISIBLE_COUNT)}
                  className={`${btnClass("subtle", "lg")} mt-4 w-full`}
                >
                  {locale === "en"
                    ? `Show more (${primaryList.length - visibleCount})`
                    : locale === "zh-Hans"
                      ? `显示更多结果（剩余 ${primaryList.length - visibleCount} 笔）`
                      : `顯示更多結果（尚餘 ${primaryList.length - visibleCount} 筆）`}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Right column: Characters (1/3) */}
        {typeFilter !== "char" && (
          <aside className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 border-b border-paper-border pb-2">
              <h2 className="font-serif text-[17px] font-semibold text-ink">
                {locale === "en"
                  ? "Character preview"
                  : locale === "zh-Hans"
                    ? "相关字预览"
                    : "相關字預覽"}
                <span className="ml-2 font-sans text-xs font-normal text-ink-muted">
                  — {sidebarChars.length}
                </span>
              </h2>
              {props.activeDialect !== "huiyang" && (
                <span className="shrink-0 rounded bg-paper-warm px-1.5 py-0.5 text-[11px] leading-none text-ink-muted">
                  {activeDialectLabel}
                </span>
              )}
            </div>

            {sidebarChars.length === 0 ? (
              <p className="py-6 text-xs text-ink-muted">
                {locale === "en"
                  ? "No single-character profiles matched."
                  : locale === "zh-Hans"
                    ? "暂无关联单字条目。"
                    : "暫無關聯單字條目。"}
              </p>
            ) : (
              <div className="divide-y divide-paper-border">
                {sidebarChars.map((c) => (
                  <AppLink
                    key={c.ch}
                    to={`/char/${encodeURIComponent(c.ch)}`}
                    onNavigate={props.navigate}
                    onMouseEnter={() => prefetchChar(c.ch)}
                    onFocus={() => prefetchChar(c.ch)}
                    className="group -mx-2 flex w-[calc(100%+16px)] items-start gap-3.5 rounded-lg px-2 py-3.5 text-left transition-colors hover:bg-paper"
                  >
                    <span className="w-[46px] shrink-0 text-center font-serif text-[42px] font-normal leading-none text-ink transition-colors group-hover:text-seal">
                      {c.ch}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-baseline gap-2">
                        {(() => {
                          const readings =
                            c.hpps && c.hpps.length > 0
                              ? c.hpps
                              : c.hpp
                                ? [c.hpp]
                                : [];
                          if (readings.length === 0) return null;
                          const readingMc =
                            c.hppMc && c.hppMc.length === readings.length
                              ? c.hppMc
                              : [];
                          return (
                            <span
                              className="font-ipa text-[13px] font-medium text-seal"
                              title={
                                readingMc.some(Boolean)
                                  ? readings
                                      .map((hpp, index) => {
                                        const display = formatPronForDialect(
                                          hpp,
                                          props.activeDialect,
                                        );
                                        return readingMc[index]
                                          ? `${readingMc[index]} → ${display}`
                                          : display;
                                      })
                                      .join(" · ")
                                  : undefined
                              }
                            >
                              {readings
                                .map((hpp) =>
                                  formatPronForDialect(hpp, props.activeDialect),
                                )
                                .join(" · ")}
                            </span>
                          );
                        })()}
                        {c.mc && (
                          <span className="truncate text-[11px] text-ink-muted">{c.mc}</span>
                        )}
                      </div>
                      {(c.zh || c.en) && (
                        <p className="line-clamp-2 text-xs leading-snug text-ink-secondary">
                          {locale === "en" ? c.en || c.zh : c.zh || c.en}
                        </p>
                      )}
                      <div className="pt-0.5 text-[11px] text-ink-muted group-hover:text-seal transition-colors">
                        {locale === "en"
                          ? "Character profile ▸"
                          : locale === "zh-Hans"
                            ? "单字详情 ▸"
                            : "單字詳情 ▸"}
                      </div>
                    </div>
                  </AppLink>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
