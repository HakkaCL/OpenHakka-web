import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bookmark, ChevronRight, Search, X } from "lucide-react";
import type {
  DialectMeta,
  FeaturedCharPreview,
  FeaturedWordPreview,
  Manifest,
  NotationMode,
} from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { useAnnounce } from "../engine/a11y";
import { prefetchChar, prefetchWord } from "../engine/dataLoader";
import { formatHppSequence } from "../engine/phonology";
import type { MatchKind, SearchResultItem } from "../engine/search";
import { searchClient, type SearchIndexStatus } from "../engine/searchClient";
import type { SidebarCharPreview } from "../engine/searchIndex";
import type { SavedEntry } from "../engine/userStorage";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { GradeBadge } from "../components/GradeBadge";

interface Props {
  manifest: Manifest;
  searchStatus: SearchIndexStatus;
  activeDialect: string;
  notation: NotationMode;
  nlFuzzy: boolean;
  dark: boolean;
  initialQuery: string;
  recent: SavedEntry[];
  onClearRecent: () => void;
  bookmarks: SavedEntry[];
  navigate: (path: string) => void;
  openContribute: (trigger: ContributionTrigger) => void;
}

const QUICK_QUERIES = ["發夢", "回家", "thumb", "ngai2", "𠊎兜", "㓾豬", "手指公", "lit"];
const INITIAL_VISIBLE_COUNT = 25;

export function DictionaryPage(props: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [typeFilter, setTypeFilter] = useState<"all" | "word" | "char">("all");
  const [dialectFilter, setDialectFilter] = useState<string>("ALL");
  const [draft, setDraft] = useState(props.initialQuery);
  const [activeQuery, setActiveQuery] = useState(props.initialQuery);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [capped, setCapped] = useState(false);
  const [sidebarChars, setSidebarChars] = useState<SidebarCharPreview[]>([]);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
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

  const syncUrlNow = (nextQuery: string) => {
    clearUrlTimer();
    const url = nextQuery.trim() ? `/?q=${encodeURIComponent(nextQuery)}` : "/";
    if (window.location.pathname + window.location.search !== url) {
      window.history.replaceState({}, "", url);
    }
  };

  const scheduleUrlSync = (nextQuery: string, delayMs = 300) => {
    clearUrlTimer();
    urlTimerRef.current = window.setTimeout(() => {
      urlTimerRef.current = null;
      if (!isComposingRef.current) {
        syncUrlNow(nextQuery);
      }
    }, delayMs);
  };

  const scheduleSearchQuery = (nextQuery: string, delayMs = 100) => {
    clearSearchTimer();
    if (!nextQuery.trim()) {
      setActiveQuery("");
      syncUrlNow("");
      return;
    }
    searchTimerRef.current = window.setTimeout(() => {
      searchTimerRef.current = null;
      if (!isComposingRef.current) {
        setActiveQuery(nextQuery);
      }
    }, delayMs);
    scheduleUrlSync(nextQuery, 300);
  };

  const commitQueryNow = (nextQuery: string) => {
    clearSearchTimer();
    setActiveQuery(nextQuery);
    syncUrlNow(nextQuery);
  };

  useEffect(() => {
    if (!isComposingRef.current) {
      clearSearchTimer();
      setDraft(props.initialQuery);
      setActiveQuery(props.initialQuery);
    }
  }, [props.initialQuery]);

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
          announce(
            resp.capped
              ? t.resultsCountCapped(resp.results.length, resp.totalMatches)
              : t.resultsCount(resp.results.length),
          );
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
  const formatHuiyangRef = (hpp: string) =>
    formatHppSequence(hpp, props.notation, "huiyang", {
      nlFuzzy: props.nlFuzzy,
      toneValues: huiyangMeta?.toneValues,
    });
  const formatResultPron = (item: SearchResultItem) => {
    const matchedDialect =
      dialectFilter !== "ALL" && (item.dialectMask & (dialectBit ?? 0)) !== 0
        ? dialectFilter
        : "huiyang";
    return formatPronForDialect(item.primaryHpp, matchedDialect);
  };

  const featuredWordItems = useMemo<FeaturedWordPreview[]>(
    () => props.manifest.featuredWordItems ?? [],
    [props.manifest.featuredWordItems],
  );

  const featuredCharMap = useMemo(() => {
    const map = new Map<string, FeaturedCharPreview>();
    for (const item of props.manifest.featuredCharItems ?? []) {
      map.set(item.c, item);
    }
    return map;
  }, [props.manifest.featuredCharItems]);

  const isSearching = activeQuery.trim().length > 0;
  const primaryList = typeFilter === "char" ? [] : wordResults;
  const isReadyForCurrentType =
    typeFilter === "char" ? props.searchStatus.coreCharsReady : props.searchStatus.searchCoreReady;
  const visiblePrimaryList = primaryList.slice(0, visibleCount);
  const visibleCharResults = results.slice(0, visibleCount);

  return (
    <div className={isSearching ? "min-h-[calc(100vh-120px)] bg-paper-elevated" : "animate-rise"}>
      {/* Shared search header container so <input> stays mounted across hero/results transitions */}
      <div
        className={
          isSearching
            ? "border-b border-paper-border bg-paper-elevated transition-[border-color,box-shadow] focus-within:border-seal focus-within:shadow-[inset_0_-1px_0_0_var(--accent-seal)]"
            : ""
        }
      >
        <div
          className={
            isSearching
              ? "mx-auto max-w-[1140px] px-4 sm:px-6"
              : "mx-auto max-w-[740px] px-4 pb-12 pt-14 text-center sm:px-6 sm:pb-16 sm:pt-20"
          }
        >
          {!isSearching && (
            <>
              <img
                src={props.dark ? "/hakkacl-symbol-on-dark.svg" : "/hakkacl-symbol-color.svg"}
                alt="HakkaCL"
                width={48}
                height={48}
                className="mx-auto h-12 w-12"
              />
              <h1 className="mt-4 font-serif text-3xl font-semibold leading-[1.15] tracking-tight text-ink text-balance sm:text-[42px]">
                {t.siteTitle}
              </h1>
              <p className="mt-2.5 font-mono text-[13px] text-ink-muted">
                {locale === "en"
                  ? `${props.manifest.counts.words.toLocaleString()} words · ${props.manifest.counts.chars.toLocaleString()} chars · ${props.manifest.counts.cldfVarieties} varieties`
                  : locale === "zh-Hans"
                    ? `${props.manifest.counts.words.toLocaleString()} 词条 · ${props.manifest.counts.chars.toLocaleString()} 单字 · ${props.manifest.counts.cldfVarieties} 方言点`
                    : `${props.manifest.counts.words.toLocaleString()} 詞條 · ${props.manifest.counts.chars.toLocaleString()} 單字 · ${props.manifest.counts.cldfVarieties} 方言點`}
              </p>
            </>
          )}

          {/* Persistent omnibox / results-bar form (exact same tree slot in both states) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isComposingRef.current) {
                commitQueryNow(draft);
              }
            }}
            className={
              isSearching
                ? "group flex h-[54px] items-center gap-3"
                : "group mt-7 rounded-2xl border border-paper-control bg-paper-elevated shadow-sheet transition-all focus-within:border-seal/70 focus-within:ring-4 focus-within:ring-seal/10"
            }
          >
            <div className={isSearching ? "flex w-full items-center gap-3" : "flex h-[56px] items-center gap-3 px-4 sm:px-5"}>
              <Search className={isSearching ? "h-4 w-4 shrink-0 text-ink-muted transition-colors group-focus-within:text-seal" : "h-5 w-5 shrink-0 text-ink-muted transition-colors group-focus-within:text-seal"} />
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
                  scheduleSearchQuery(val, 100);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft(val);
                  if (isComposingRef.current || (e.nativeEvent as InputEvent).isComposing) {
                    clearUrlTimer();
                    clearSearchTimer();
                    return;
                  }
                  scheduleSearchQuery(val, 100);
                }}
                placeholder={t.searchPlaceholder}
                className={
                  isSearching
                    ? "w-full bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus:outline-none"
                    : "w-full bg-transparent text-[16px] text-ink placeholder:text-ink-muted focus:outline-none sm:text-[17px]"
                }
                aria-label={t.searchAriaLabel}
              />
              {(draft || isSearching) && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft("");
                    commitQueryNow("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label={t.clearSearchAria}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full p-1.5 text-ink-muted hover:bg-paper-warm hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {!isSearching && (
                <span className="hidden sm:inline-block shrink-0 rounded-full bg-paper-warm px-2.5 py-1 text-[11px] font-medium text-ink-secondary">
                  {activeDialectLabel}
                </span>
              )}
            </div>
          </form>

          {!isSearching && (
            <>
              {/* Quiet text quick-try links */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-[13px] text-ink-muted">
                <span>{t.quickTryLabel}</span>
                {QUICK_QUERIES.map((q, idx) => (
                  <span key={q} className="inline-flex items-center gap-2.5">
                    {idx > 0 && <span className="text-paper-borderStrong">·</span>}
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(q);
                        commitQueryNow(q);
                      }}
                      className="text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                    >
                      {q}
                    </button>
                  </span>
                ))}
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
                        <button
                          key={`bm-${b.kind}-${b.text}`}
                          type="button"
                          onClick={() =>
                            props.navigate(
                              b.kind === "char"
                                ? `/char/${encodeURIComponent(b.text)}`
                                : `/word/${encodeURIComponent(b.text)}`,
                            )
                          }
                          className="font-serif text-[13px] text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                        >
                          {b.text}
                        </button>
                      ))}
                    </div>
                  )}
                  {props.recent.length > 0 && (
                    <div className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                      <span>{t.recentLabel}</span>
                      {props.recent.slice(0, 6).map((r) => (
                        <button
                          key={`rc-${r.kind}-${r.text}`}
                          type="button"
                          onClick={() =>
                            props.navigate(
                              r.kind === "char"
                                ? `/char/${encodeURIComponent(r.text)}`
                                : `/word/${encodeURIComponent(r.text)}`,
                            )
                          }
                          className="font-serif text-[13px] text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                        >
                          {r.text}
                        </button>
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
            </>
          )}
        </div>
      </div>

      {!isSearching ? (
        /* Editorial Specimen Section */
        <section className="border-t border-paper-border bg-paper-elevated/60">
          <div className="mx-auto grid max-w-[1040px] gap-12 px-4 py-10 sm:px-6 lg:grid-cols-[1.55fr_1fr]">
            {/* Left: borderless 2-column hairline list of featured A-grade words */}
            <div>
              <div className="flex items-baseline justify-between border-b border-paper-border pb-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.featuredTitle}
                </h2>
                {props.activeDialect !== "huiyang" && (
                  <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] leading-none text-ink-muted">
                    {t.huiyangRefTag}
                  </span>
                )}
              </div>
              <div className="grid gap-x-8 sm:grid-cols-2">
                {featuredWordItems.map((item) => (
                  <button
                    key={item.w}
                    type="button"
                    onMouseEnter={() => prefetchWord(item.w)}
                    onFocus={() => prefetchWord(item.w)}
                    onClick={() => props.navigate(`/word/${encodeURIComponent(item.w)}`)}
                    className="group border-b border-paper-border/80 py-3.5 text-left transition-colors hover:border-seal/40"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-serif text-[21px] font-medium text-ink transition-colors group-hover:text-seal">
                        {item.w}
                      </span>
                      <span className="truncate font-ipa text-[13px] text-seal">
                        {formatHuiyangRef(item.p)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-ink-secondary">
                      {locale === "en" ? item.en : item.zh || item.en}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Right: HakkaAtlas-style 4x2 glyph tile grid */}
            <div className="flex flex-col">
              <h2 className="border-b border-paper-border pb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {t.featuredCharsTitle}
              </h2>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {props.manifest.featuredChars.map((ch) => {
                  const rec = featuredCharMap.get(ch);
                  const activeReading = rec?.r?.[props.activeDialect]?.[0];
                  const hy = activeReading ?? rec?.r?.huiyang?.[0] ?? "";
                  const readingDialect = activeReading ? props.activeDialect : "huiyang";
                  return (
                    <button
                      key={ch}
                      type="button"
                      onMouseEnter={() => prefetchChar(ch)}
                      onFocus={() => prefetchChar(ch)}
                      onClick={() => props.navigate(`/char/${encodeURIComponent(ch)}`)}
                      className="group flex min-h-[96px] flex-col items-center justify-center rounded-lg border border-paper-border bg-paper-elevated px-1.5 py-3 transition-colors hover:border-seal/50"
                    >
                      <span className="font-serif text-[30px] leading-none text-ink transition-colors group-hover:text-seal">
                        {ch}
                      </span>
                      <span className="mt-1.5 truncate max-w-full font-ipa text-[11px] text-seal">
                        {hy ? formatPronForDialect(hy, readingDialect) : "—"}
                      </span>
                      <span
                        className="mt-0.5 truncate max-w-full text-[11px] text-ink-muted"
                        title={rec?.mc || undefined}
                      >
                        {rec?.mc
                          ? rec.mc.replace(/([三四])[A-C]/g, "$1")
                          : locale === "en"
                            ? "Colloquial"
                            : locale === "zh-Hans"
                              ? "口语本字"
                              : "口語本字"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => props.navigate("/annotate")}
                className="group mt-6 flex items-center justify-between border-t border-paper-border pt-4 text-left text-sm text-ink-secondary transition-colors hover:text-seal"
              >
                <span className="font-serif font-medium">{t.annTitle}</span>
                <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* Search Results View — Jisho.org 2:1 Borderless Split */
        <>
          {/* Single clean facet bar */}
          <div className="border-b border-paper-border bg-paper/65">
        <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Recessed segmented capsule for type */}
            <div className="inline-flex items-center rounded-full border border-paper-border/80 bg-paper-warm p-0.5">
              {(["all", "word", "char"] as const).map((tp) => {
                const active = typeFilter === tp;
                const label = tp === "all" ? t.typeAll : tp === "word" ? t.typeWord : t.typeChar;
                return (
                  <button
                    key={tp}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypeFilter(tp)}
                    className={`rounded-full px-3 py-0.5 transition-all ${
                      active
                        ? "bg-paper-elevated font-medium text-seal shadow-sheet"
                        : "text-ink-secondary hover:text-ink"
                    }`}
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
              className="rounded-full border border-paper-border bg-paper-elevated px-2.5 py-1 text-ink-secondary focus:border-seal focus:outline-none"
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
              <span className="rounded-full bg-paper-warm px-2 py-0.5 text-[11px] text-ink-muted">
                {t.loadingExtended}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Jisho-style 2:1 Borderless Split */}
      <div className="mx-auto grid max-w-[1140px] items-start gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[2fr_1fr]">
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
            !isReadyForCurrentType || (typeFilter !== "char" && !props.searchStatus.extendedReady) ? (
              <div className="py-16 text-center text-sm text-ink-muted">
                {!isReadyForCurrentType ? t.loadingIndex : t.loadingExtended}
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
                      className="inline-flex items-center gap-1.5 rounded-full border border-seal/40 bg-seal-soft px-4 py-1.5 text-xs font-medium text-seal transition-colors hover:bg-seal hover:text-seal-on"
                    >
                      {locale === "en"
                        ? `Missing "${activeQuery.trim()}"? Contribute it →`
                        : locale === "zh-Hans"
                          ? `词典尚未收录「${activeQuery.trim()}」？立即贡献新词 →`
                          : `詞典尚未收錄「${activeQuery.trim()}」？立即貢獻新詞 →`}
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2 text-xs text-ink-muted">
                  {QUICK_QUERIES.slice(0, 5).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setDraft(q);
                        commitQueryNow(q);
                      }}
                      className="underline decoration-paper-borderStrong underline-offset-4 hover:text-seal"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )
          ) : typeFilter === "char" ? (
            <div>
              <div className="divide-y divide-paper-border">
                {visibleCharResults.map((item) => (
                  <button
                    key={`char:${item.headword}`}
                    type="button"
                    onMouseEnter={() => prefetchChar(item.headword)}
                    onFocus={() => prefetchChar(item.headword)}
                    onClick={() => props.navigate(`/char/${encodeURIComponent(item.headword)}`)}
                    className="group -mx-3 grid w-[calc(100%+24px)] gap-3 rounded-lg px-3 py-4 text-left transition-colors hover:bg-paper sm:grid-cols-[150px_1fr]"
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="font-serif text-4xl font-normal text-ink transition-colors group-hover:text-seal">
                        {item.headword}
                      </span>
                      <span className="font-ipa text-[13px] text-seal">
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
                  </button>
                ))}
              </div>
              {results.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + INITIAL_VISIBLE_COUNT)}
                  className="mt-4 w-full rounded-lg border border-paper-border bg-paper py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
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
                  <button
                    key={`word:${item.headword}`}
                    type="button"
                    onMouseEnter={() => prefetchWord(item.headword)}
                    onFocus={() => prefetchWord(item.headword)}
                    onClick={() => props.navigate(`/word/${encodeURIComponent(item.headword)}`)}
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
                        <span className="text-xs text-ink-muted">({item.simp})</span>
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
                </button>
              ))}
              </div>
              {primaryList.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + INITIAL_VISIBLE_COUNT)}
                  className="mt-4 w-full rounded-lg border border-paper-border bg-paper py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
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
            <div className="flex items-baseline justify-between border-b border-paper-border pb-2">
              <h2 className="font-serif text-[17px] font-semibold text-ink">
                {t.charsSidebarTitle}
                <span className="ml-2 font-sans text-xs font-normal text-ink-muted">
                  — {sidebarChars.length}
                </span>
              </h2>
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
                  <button
                    key={c.ch}
                    type="button"
                    onMouseEnter={() => prefetchChar(c.ch)}
                    onFocus={() => prefetchChar(c.ch)}
                    onClick={() => props.navigate(`/char/${encodeURIComponent(c.ch)}`)}
                    className="group -mx-2 flex w-[calc(100%+16px)] items-start gap-3.5 rounded-lg px-2 py-3.5 text-left transition-colors hover:bg-paper"
                  >
                    <span className="w-[46px] shrink-0 text-center font-serif text-[42px] font-normal leading-none text-ink transition-colors group-hover:text-seal">
                      {c.ch}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-baseline gap-2">
                        {c.hpp && (
                          <span className="font-ipa text-[13px] font-medium text-seal">
                            {formatPronForDialect(c.hpp, props.activeDialect)}
                          </span>
                        )}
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
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
        </>
      )}
    </div>
  );
}
