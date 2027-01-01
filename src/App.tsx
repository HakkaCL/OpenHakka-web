import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Locale, Manifest, NotationMode, ThemeMode } from "./types";
import { LiveAnnouncerProvider, useAnnounce } from "./engine/a11y";
import { loadManifest } from "./engine/dataLoader";
import { searchClient, type SearchIndexStatus } from "./engine/searchClient";
import { cycleThemeMode, resolveIsDark } from "./engine/theme";
import {
  clearRecent as clearStoredRecent,
  loadBookmarks,
  loadPrefs,
  loadRecent,
  loadSubmittedContributions,
  loadThemeMode,
  pushRecent,
  recordSubmittedContribution,
  saveContributionDraft,
  savePrefs,
  saveThemeMode,
  type SavedEntry,
  type SubmittedContribution,
  toggleBookmark as toggleStoredBookmark,
} from "./engine/userStorage";
import type { ContributionTrigger } from "./engine/contribution";
import {
  CONTRIBUTION_HANDOFF_PARAM,
  contributionDraftStorageKey,
  contributionTriggerFromHandoff,
  parseContributionHandoffHash,
} from "./engine/contributionHandoff";
import { I18nContext, MESSAGES } from "./i18n/messages";
import { Header, type RouteName } from "./components/Header";
import { btnClass } from "./components/ui/controls";
import { SearchStrip, type SearchStripTab } from "./components/SearchStrip";
import { ContributionDrawer } from "./components/ContributionDrawer";
import { AppLink } from "./components/AppLink";
import { DictionaryPage } from "./pages/DictionaryPage";
import { isNativeApp } from "./platform/native";

const WordDetailPage = lazy(() =>
  import("./pages/WordDetailPage").then((m) => ({ default: m.WordDetailPage })),
);
const CharDetailPage = lazy(() =>
  import("./pages/CharDetailPage").then((m) => ({ default: m.CharDetailPage })),
);
const AnnotatorPage = lazy(() =>
  import("./pages/AnnotatorPage").then((m) => ({ default: m.AnnotatorPage })),
);
const ReviewQueuePage = lazy(() =>
  import("./pages/ReviewQueuePage").then((m) => ({ default: m.ReviewQueuePage })),
);
const PhonologyGuidePage = lazy(() =>
  import("./pages/PhonologyGuidePage").then((m) => ({ default: m.PhonologyGuidePage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })),
);

const CJK_FONTS_TC =
  "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600&family=Noto+Serif+TC:wght@400;500;600;700&display=swap";
const CJK_FONTS_SC =
  "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600&family=Noto+Serif+SC:wght@400;500;600;700&display=swap";

function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function RouteFocusAnnouncer({
  routeKey,
  title,
  mainRef,
}: {
  routeKey: string;
  title: string;
  mainRef: RefObject<HTMLElement | null>;
}) {
  const announce = useAnnounce();
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastKeyRef.current === null) {
      lastKeyRef.current = routeKey;
      return;
    }
    if (lastKeyRef.current !== routeKey) {
      lastKeyRef.current = routeKey;
      mainRef.current?.focus({ preventScroll: true });
      announce(title);
    }
  }, [routeKey, title, mainRef, announce]);

  return null;
}

class AppErrorBoundary extends Component<
  {
    title: string;
    desc: string;
    reloadLabel: string;
    backLabel: string;
    onBack: () => void;
    children: ReactNode;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center space-y-4">
        <h1 className="font-serif text-2xl font-semibold text-ink">{this.props.title}</h1>
        <p className="text-sm text-ink-secondary">{this.props.desc}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`${btnClass("primary", "lg")} px-5 text-sm`}
          >
            {this.props.reloadLabel}
          </button>
          <AppLink
            to="/"
            onNavigate={() => {
              this.setState({ hasError: false });
              this.props.onBack();
            }}
            className={`${btnClass("secondary", "lg")} px-5 text-sm`}
          >
            {this.props.backLabel}
          </AppLink>
        </div>
      </div>
    );
  }
}

function parseLocation(pathname: string, search: string): { route: RouteName; param: string; fromWord: string } {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const fromWord = new URLSearchParams(search).get("from") || "";
  if (clean === "/") return { route: "dict", param: "", fromWord: "" };
  if (clean === "/guide") return { route: "guide", param: "", fromWord: "" };
  if (clean === "/annotate") return { route: "annotate", param: "", fromWord: "" };
  if (clean === "/review") return { route: "review", param: "", fromWord: "" };
  if (clean === "/about") return { route: "about", param: "", fromWord: "" };
  if (clean.startsWith("/word/")) {
    const decoded = safeDecodeURIComponent(clean.slice(6));
    if (decoded === null || !decoded) return { route: "notfound", param: clean, fromWord: "" };
    return { route: "word", param: decoded, fromWord: "" };
  }
  if (clean.startsWith("/char/")) {
    const decoded = safeDecodeURIComponent(clean.slice(6));
    if (decoded === null || !decoded) return { route: "notfound", param: clean, fromWord: "" };
    return { route: "char", param: decoded, fromWord };
  }
  return { route: "notfound", param: clean, fromWord: "" };
}

let incomingContributionResolved = false;
let incomingContribution: ContributionTrigger | null = null;

function takeIncomingContributionTrigger(): ContributionTrigger | null {
  if (incomingContributionResolved) return incomingContribution;
  incomingContributionResolved = true;
  if (typeof window === "undefined") return null;

  const cleanPath = window.location.pathname.replace(/\/+$/, "") || "/";
  if (cleanPath !== "/review") return null;
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (!hashParams.has(CONTRIBUTION_HANDOFF_PARAM)) return null;

  const handoff = parseContributionHandoffHash(window.location.hash);
  // The fragment carries user-entered text. Consume it once and keep it out of
  // the address bar and subsequent browser history entries.
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname + window.location.search,
  );
  if (!handoff) return null;

  saveContributionDraft(contributionDraftStorageKey(handoff.trigger), handoff.draft);
  incomingContribution = contributionTriggerFromHandoff(handoff);
  return incomingContribution;
}

export function App() {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));
  const [query, setQuery] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") || "";
  });
  const [homeResetSeq, setHomeResetSeq] = useState(0);
  const [annotatorDraft, setAnnotatorDraft] = useState("");
  const mainRef = useRef<HTMLElement>(null);

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [searchStatus, setSearchStatus] = useState<SearchIndexStatus>(() => searchClient.getStatus());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [manifestReloadSeq, setManifestReloadSeq] = useState(0);

  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [activeDialect, setActiveDialect] = useState(initialPrefs.activeDialect ?? "huiyang");
  const [notation, setNotation] = useState<NotationMode>(initialPrefs.notation ?? "hpp");
  const [nlFuzzy, setNlFuzzy] = useState(initialPrefs.nlFuzzy ?? false);
  const [locale, setLocale] = useState<Locale>(initialPrefs.locale ?? "zh-Hant");
  const [recent, setRecent] = useState<SavedEntry[]>(() => loadRecent());
  const [bookmarks, setBookmarks] = useState<SavedEntry[]>(() => loadBookmarks());
  const [submittedMap, setSubmittedMap] = useState<Record<string, SubmittedContribution>>(() =>
    loadSubmittedContributions(),
  );
  const [contributionTrigger, setContributionTrigger] = useState<ContributionTrigger | null>(
    takeIncomingContributionTrigger,
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [systemDark, setSystemDark] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const dark = resolveIsDark(themeMode, systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    saveThemeMode(themeMode);
  }, [dark, themeMode]);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (isNativeApp()) return;
    const link = document.getElementById("openhakka-cjk-fonts") as HTMLLinkElement | null;
    if (link) {
      const targetHref = locale === "zh-Hans" ? CJK_FONTS_SC : CJK_FONTS_TC;
      if (link.getAttribute("href") !== targetHref) {
        link.setAttribute("href", targetHref);
      }
    }
  }, [locale]);

  useEffect(() => {
    savePrefs({ activeDialect, notation, nlFuzzy, locale });
  }, [activeDialect, notation, nlFuzzy, locale]);

  useEffect(() => {
    const onPop = () => {
      const nextSearch = window.location.search;
      setLoc({ pathname: window.location.pathname, search: nextSearch });
      const clean = window.location.pathname.replace(/\/+$/, "") || "/";
      if (clean === "/") {
        const nextQ = new URLSearchParams(nextSearch).get("q") || "";
        setQuery(nextQ);
        if (!nextQ) setHomeResetSeq((n) => n + 1);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => searchClient.subscribeStatus(setSearchStatus), []);

  useEffect(() => {
    let alive = true;
    setLoadError(null);
    loadManifest()
      .then((m) => {
        if (!alive) return;
        setManifest(m);
        setActiveDialect((prev) =>
          m.dialects.some((d) => d.slug === prev) ? prev : "huiyang",
        );
        // Download, parse, and index all 105k words & 16k chars off the main thread
        searchClient.init(m.builtAt, { useCache: !isNativeApp() });
      })
      .catch((err) => {
        if (alive) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      alive = false;
    };
  }, [manifestReloadSeq]);

  const navigate = useCallback((nextPath: string) => {
    const currentFull = window.location.pathname + window.location.search;
    if (currentFull !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    const qIdx = nextPath.indexOf("?");
    if (qIdx >= 0) {
      const p = nextPath.slice(0, qIdx);
      const s = nextPath.slice(qIdx);
      setLoc({ pathname: p, search: s });
      if (p === "/") {
        setQuery(new URLSearchParams(s).get("q") || "");
      }
    } else {
      setLoc({ pathname: nextPath, search: "" });
      if (nextPath === "/") {
        setQuery("");
        setHomeResetSeq((n) => n + 1);
      }
    }
    if (window.scrollY > 110) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, []);

  const { route, param, fromWord } = parseLocation(loc.pathname, loc.search);
  const t = MESSAGES[locale];

  const pageTitle = useMemo(() => {
    const base = locale === "en" ? t.siteTitle : `${t.siteTitle}｜OpenHakka`;
    if (route === "word" && param) return `${param} — ${base}`;
    if (route === "char" && param) return `${param} — ${base}`;
    if (route === "guide") return `${t.navGuide} — ${base}`;
    if (route === "annotate") return `${t.annTitle} — ${base}`;
    if (route === "review") return `${t.reviewTitle} — ${base}`;
    if (route === "about") return `${t.aboutTitle} — ${base}`;
    if (route === "notfound") return `${t.notFoundTitle} — ${base}`;
    return base;
  }, [route, param, t, locale]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = pageTitle;
  }, [pageTitle]);

  useEffect(() => {
    if (route === "word" && param) {
      setRecent(pushRecent({ kind: "word", text: param }));
    } else if (route === "char" && param) {
      setRecent(pushRecent({ kind: "char", text: param }));
    }
  }, [route, param]);

  const handleToggleBookmark = useCallback((entry: SavedEntry) => {
    setBookmarks(toggleStoredBookmark(entry));
  }, []);

  const handleClearRecent = useCallback(() => {
    setRecent(clearStoredRecent());
  }, []);

  const handleContributionSubmitted = useCallback((item: SubmittedContribution) => {
    setSubmittedMap(recordSubmittedContribution(item));
  }, []);

  const handleCloseContribution = useCallback(() => {
    setContributionTrigger(null);
  }, []);

  const groupWord =
    route === "word"
      ? param
      : route === "char" && fromWord && Array.from(fromWord).includes(param)
        ? fromWord
        : "";

  const stripTabs: SearchStripTab[] = useMemo(() => {
    if (route !== "word" && route !== "char") return [];
    if (groupWord) {
      const uChars = [...new Set(Array.from(groupWord))];
      if (uChars.length >= 2) {
        return [
          {
            label: groupWord,
            path: `/word/${encodeURIComponent(groupWord)}`,
            active: route === "word",
          },
          ...uChars.map((ch) => ({
            label: ch,
            path: `/char/${encodeURIComponent(ch)}?from=${encodeURIComponent(groupWord)}`,
            active: route === "char" && param === ch,
          })),
        ];
      }
    }
    return [{ label: param, path: loc.pathname + loc.search, active: true }];
  }, [route, param, groupWord, loc.pathname, loc.search]);

  const handleSendToAnnotator = useCallback(
    (text: string) => {
      setAnnotatorDraft(text);
      navigate("/annotate");
    },
    [navigate],
  );

  const handleQuerySubmit = useCallback(
    (nextQuery: string) => {
      setQuery(nextQuery);
      navigate(nextQuery.trim() ? `/?q=${encodeURIComponent(nextQuery)}` : "/");
    },
    [navigate],
  );

  return (
    <I18nContext.Provider value={{ locale, t }}>
      <LiveAnnouncerProvider>
        <RouteFocusAnnouncer
          routeKey={`${route}:${param}`}
          title={pageTitle}
          mainRef={mainRef}
        />
        <div className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-seal focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-seal-on focus:shadow-card"
        >
          {t.skipToMain}
        </a>
        {manifest ? (
          <Header
            route={route}
            navigate={navigate}
            dialects={manifest.dialects}
            activeDialect={activeDialect}
            setActiveDialect={setActiveDialect}
            notation={notation}
            setNotation={setNotation}
            nlFuzzy={nlFuzzy}
            setNlFuzzy={setNlFuzzy}
            locale={locale}
            setLocale={setLocale}
            dark={dark}
            themeMode={themeMode}
            setThemeMode={setThemeMode}
            cycleTheme={() => setThemeMode((m) => cycleThemeMode(m))}
          />
        ) : (
          <header className="no-print sticky top-0 z-30 border-b border-paper-border bg-paper/95 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-2.5 px-4 sm:px-6">
              <img
                src={dark ? "/hakkacl-symbol-on-dark.svg" : "/hakkacl-symbol-color.svg"}
                alt="HakkaCL"
                width={30}
                height={30}
                className="h-7 w-7 shrink-0 sm:h-[30px] sm:w-[30px]"
              />
              <span className="font-serif text-[15px] font-semibold tracking-tight text-ink sm:text-[16px]">
                {t.navTitle}
              </span>
            </div>
          </header>
        )}

        {manifest && (route === "word" || route === "char") && (
          <SearchStrip
            initialValue={groupWord || param}
            onQuerySubmit={handleQuerySubmit}
            manifest={manifest}
            searchStatus={searchStatus}
            activeDialect={activeDialect}
            notation={notation}
            nlFuzzy={nlFuzzy}
            navigate={navigate}
            tabs={stripTabs}
          />
        )}

        <main id="main" ref={mainRef} tabIndex={-1} className="flex flex-1 flex-col focus:outline-none">
          <AppErrorBoundary
            title={t.unexpectedErrorTitle}
            desc={t.unexpectedErrorDesc}
            reloadLabel={t.reloadPageLabel}
            backLabel={t.backToDict}
            onBack={() => navigate("/")}
          >
          {loadError ? (
            <div className="mx-auto max-w-xl px-4 py-20 text-center">
              <div role="alert" className="space-y-4 rounded-lg border border-seal/30 bg-seal-soft p-6 text-sm text-seal">
                <p className="font-medium">{t.loadErrorLabel}</p>
                <details className="text-left text-xs text-ink-secondary">
                  <summary className="cursor-pointer select-none text-center text-ink-muted hover:text-ink">
                    {locale === "en" ? "Technical details" : locale === "zh-Hans" ? "技术详情" : "技術詳情"}
                  </summary>
                  <p className="mt-2 break-all rounded bg-paper px-3 py-2 font-mono">{loadError}</p>
                </details>
                <button
                  type="button"
                  onClick={() => setManifestReloadSeq((n) => n + 1)}
                  className={`${btnClass("primary", "lg")} px-5`}
                >
                  {t.retryLabel}
                </button>
              </div>
            </div>
          ) : !manifest ? (
            <div className="mx-auto max-w-xl px-4 py-28 text-center">
              <div className="font-serif text-xl text-ink-secondary">{t.siteTitle}</div>
              <div className="mt-2 font-mono text-xs text-ink-muted">{t.loadingIndex}</div>
            </div>
          ) : route === "notfound" ? (
            <div className="mx-auto max-w-lg px-4 py-24 text-center space-y-4">
              <div className="font-mono text-xs text-ink-muted">{param}</div>
              <h1 className="font-serif text-2xl font-semibold text-ink">{t.notFoundTitle}</h1>
              <p className="text-sm text-ink-secondary">{t.notFoundDesc}</p>
              <div className="pt-2">
                <AppLink
                  to="/"
                  onNavigate={navigate}
                  className={`${btnClass("primary", "lg")} px-5 text-sm`}
                >
                  {t.backToDict}
                </AppLink>
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="min-h-[60vh] bg-paper-elevated px-4 py-20 text-center text-sm text-ink-muted">
                  {t.loadingGeneric}
                </div>
              }
            >
              {route === "word" ? (
                <WordDetailPage
                  headword={param}
                  manifest={manifest}
                  coreCharsReady={searchStatus.coreCharsReady}
                  activeDialect={activeDialect}
                  setActiveDialect={setActiveDialect}
                  notation={notation}
                  setNotation={setNotation}
                  nlFuzzy={nlFuzzy}
                  isBookmarked={bookmarks.some((b) => b.kind === "word" && b.text === param)}
                  onToggleBookmark={() => handleToggleBookmark({ kind: "word", text: param })}
                  navigate={navigate}
                  sendToAnnotator={handleSendToAnnotator}
                  openContribute={setContributionTrigger}
                />
              ) : route === "char" ? (
                <CharDetailPage
                  char={param}
                  manifest={manifest}
                  coreCharsReady={searchStatus.coreCharsReady}
                  activeDialect={activeDialect}
                  setActiveDialect={setActiveDialect}
                  notation={notation}
                  setNotation={setNotation}
                  nlFuzzy={nlFuzzy}
                  dark={dark}
                  isBookmarked={bookmarks.some((b) => b.kind === "char" && b.text === param)}
                  onToggleBookmark={() => handleToggleBookmark({ kind: "char", text: param })}
                  navigate={navigate}
                  sendToAnnotator={handleSendToAnnotator}
                  openContribute={setContributionTrigger}
                />
              ) : route === "guide" ? (
                <PhonologyGuidePage
                  manifest={manifest}
                  activeDialect={activeDialect}
                  setActiveDialect={setActiveDialect}
                  nlFuzzy={nlFuzzy}
                  navigate={navigate}
                />
              ) : route === "annotate" ? (
                <AnnotatorPage
                  manifest={manifest}
                  activeDialect={activeDialect}
                  setActiveDialect={setActiveDialect}
                  notation={notation}
                  setNotation={setNotation}
                  nlFuzzy={nlFuzzy}
                  initialText={annotatorDraft}
                  navigate={navigate}
                />
              ) : route === "review" ? (
                <ReviewQueuePage
                  manifest={manifest}
                  notation={notation}
                  nlFuzzy={nlFuzzy}
                  navigate={navigate}
                  openContribute={setContributionTrigger}
                  submittedMap={submittedMap}
                />
              ) : route === "about" ? (
                <AboutPage manifest={manifest} navigate={navigate} />
              ) : (
                <DictionaryPage
                  manifest={manifest}
                  searchStatus={searchStatus}
                  activeDialect={activeDialect}
                  notation={notation}
                  nlFuzzy={nlFuzzy}
                  dark={dark}
                  initialQuery={query}
                  homeResetSeq={homeResetSeq}
                  recent={recent}
                  onClearRecent={handleClearRecent}
                  bookmarks={bookmarks}
                  navigate={navigate}
                  openContribute={setContributionTrigger}
                />
              )}
            </Suspense>
          )}
          </AppErrorBoundary>
        </main>

        <footer className="no-print border-t border-paper-border bg-paper py-5 text-[11px] text-ink-muted">
          <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>
              <AppLink
                to="/about#sources"
                onNavigate={navigate}
                className="transition-colors hover:text-ink hover:underline hover:decoration-paper-borderStrong hover:underline-offset-2"
              >
                {t.footerNote}
              </AppLink>
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 shrink-0">
              <AppLink
                to="/about"
                onNavigate={navigate}
                aria-current={route === "about" ? "page" : undefined}
                className={`transition-colors ${route === "about" ? "font-medium text-seal" : "hover:text-ink"}`}
              >
                {t.navAbout}
              </AppLink>
              <a href="https://ime.hakkacl.org" target="_blank" rel="noreferrer" className="hover:text-ink transition-colors">
                {t.fleetIme} ↗
              </a>
              <a href="https://atlas.hakkacl.org" target="_blank" rel="noreferrer" className="hover:text-ink transition-colors">
                {t.fleetAtlas} ↗
              </a>
              <a href="https://github.com/HakkaCL/OpenHakka-web" target="_blank" rel="noreferrer" className="hover:text-ink transition-colors">
                GitHub ↗
              </a>
            </div>
          </div>
        </footer>

        {manifest && (
          <ContributionDrawer
            trigger={contributionTrigger}
            manifest={manifest}
            activeDialect={activeDialect}
            dark={dark}
            onClose={handleCloseContribution}
            onSubmitted={handleContributionSubmitted}
          />
        )}
        </div>
      </LiveAnnouncerProvider>
    </I18nContext.Provider>
  );
}
