import { useCallback, useEffect, useMemo, useState } from "react";
import type { Locale, Manifest, NotationMode, ThemeMode } from "./types";
import { loadManifest } from "./engine/dataLoader";
import { searchClient, type SearchIndexStatus } from "./engine/searchClient";
import {
  cycleThemeMode,
  parseThemeMode,
  resolveIsDark,
  THEME_STORAGE_KEY,
} from "./engine/theme";
import {
  clearRecent as clearStoredRecent,
  loadBookmarks,
  loadPrefs,
  loadRecent,
  loadSubmittedContributions,
  pushRecent,
  recordSubmittedContribution,
  savePrefs,
  type SavedEntry,
  type SubmittedContribution,
  toggleBookmark as toggleStoredBookmark,
} from "./engine/userStorage";
import type { ContributionTrigger } from "./engine/contribution";
import { I18nContext, MESSAGES } from "./i18n/messages";
import { Header, type RouteName } from "./components/Header";
import { SearchStrip, type SearchStripTab } from "./components/SearchStrip";
import { ContributionDrawer } from "./components/ContributionDrawer";
import { DictionaryPage } from "./pages/DictionaryPage";
import { WordDetailPage } from "./pages/WordDetailPage";
import { CharDetailPage } from "./pages/CharDetailPage";
import { AnnotatorPage } from "./pages/AnnotatorPage";
import { ReviewQueuePage } from "./pages/ReviewQueuePage";
import { PhonologyGuidePage } from "./pages/PhonologyGuidePage";

function parseLocation(pathname: string, search: string): { route: RouteName; param: string; fromWord: string } {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const fromWord = new URLSearchParams(search).get("from") || "";
  if (clean === "/") return { route: "dict", param: "", fromWord: "" };
  if (clean === "/guide") return { route: "guide", param: "", fromWord: "" };
  if (clean === "/annotate") return { route: "annotate", param: "", fromWord: "" };
  if (clean === "/review") return { route: "review", param: "", fromWord: "" };
  if (clean.startsWith("/word/")) {
    return { route: "word", param: decodeURIComponent(clean.slice(6)), fromWord: "" };
  }
  if (clean.startsWith("/char/")) {
    return { route: "char", param: decodeURIComponent(clean.slice(6)), fromWord };
  }
  return { route: "dict", param: "", fromWord: "" };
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
  const [annotatorDraft, setAnnotatorDraft] = useState("");

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [searchStatus, setSearchStatus] = useState<SearchIndexStatus>(() => searchClient.getStatus());
  const [loadError, setLoadError] = useState<string | null>(null);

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
  const [contributionTrigger, setContributionTrigger] = useState<ContributionTrigger | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return "system";
    return parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  });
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
    window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
  }, [dark, themeMode]);

  useEffect(() => {
    document.documentElement.lang = locale;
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
        setQuery(new URLSearchParams(nextSearch).get("q") || "");
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => searchClient.subscribeStatus(setSearchStatus), []);

  useEffect(() => {
    let alive = true;
    loadManifest()
      .then((m) => {
        if (!alive) return;
        setManifest(m);
        setActiveDialect((prev) =>
          m.dialects.some((d) => d.slug === prev) ? prev : "huiyang",
        );
        // Download, parse, and index all 105k words & 16k chars off the main thread
        searchClient.init(m.builtAt);
      })
      .catch((err) => {
        if (alive) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      alive = false;
    };
  }, []);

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
      }
    }
    if (window.scrollY > 110) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, []);

  const { route, param, fromWord } = parseLocation(loc.pathname, loc.search);
  const t = MESSAGES[locale];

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
      <div className="flex min-h-screen flex-col">
        {manifest && (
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

        <main className="flex-1">
          {loadError ? (
            <div className="mx-auto max-w-xl px-4 py-20 text-center">
              <div className="rounded-xl border border-seal/30 bg-seal-soft p-6 text-sm text-seal">
                {loadError}
              </div>
            </div>
          ) : !manifest ? (
            <div className="mx-auto max-w-xl px-4 py-28 text-center">
              <div className="font-serif text-xl text-ink-secondary">客家話開放詞典</div>
              <div className="mt-2 font-mono text-xs text-ink-muted">Loading dictionary index…</div>
            </div>
          ) : route === "word" ? (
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
          ) : (
            <DictionaryPage
              manifest={manifest}
              searchStatus={searchStatus}
              activeDialect={activeDialect}
              notation={notation}
              nlFuzzy={nlFuzzy}
              dark={dark}
              initialQuery={query}
              recent={recent}
              onClearRecent={handleClearRecent}
              bookmarks={bookmarks}
              navigate={navigate}
              openContribute={setContributionTrigger}
            />
          )}
        </main>

        <footer className="no-print border-t border-paper-border bg-paper py-5 text-[11px] text-ink-muted">
          <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>{t.footerNote}</p>
            <div className="flex items-center gap-4 shrink-0">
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
    </I18nContext.Provider>
  );
}
