import { useEffect, useState } from "react";
import { Bookmark, BookMarked, Check, ChevronDown, ChevronRight, ChevronUp, Copy, ExternalLink, Flag, Type } from "lucide-react";
import type { HakkaCertEntry, Manifest, MoeEntry, NotationMode, WordRecord } from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { loadHakkaCertEntry, loadMoeEntry, loadWordRecord } from "../engine/dataLoader";
import { formatHppSequence } from "../engine/phonology";
import { formatDialectName, formatShortDialectTag } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { HakkaCertVerbatimSection } from "../components/HakkaCertVerbatimSection";
import { MoeVerbatimSection } from "../components/MoeVerbatimSection";
import { NotationPills } from "../components/NotationPills";

interface Props {
  headword: string;
  manifest: Manifest;
  activeDialect: string;
  setActiveDialect: (slug: string) => void;
  notation: NotationMode;
  setNotation: (mode: NotationMode) => void;
  nlFuzzy: boolean;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  navigate: (path: string) => void;
  sendToAnnotator: (text: string) => void;
  openContribute: (trigger: ContributionTrigger) => void;
}

export function WordDetailPage(props: Props) {
  const { t, locale } = useI18n();
  const [record, setRecord] = useState<WordRecord | null>(null);
  const [moeEntry, setMoeEntry] = useState<MoeEntry | null>(null);
  const [hakkaCertEntry, setHakkaCertEntry] = useState<HakkaCertEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSecondary, setShowSecondary] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setShowSecondary(false);
    Promise.all([
      loadWordRecord(props.headword).catch(() => null),
      loadMoeEntry(props.headword).catch(() => null),
      loadHakkaCertEntry(props.headword).catch(() => null),
    ]).then(([rec, moe, cert]) => {
      if (alive) {
        setRecord(rec);
        setMoeEntry(moe);
        setHakkaCertEntry(cert);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [props.headword]);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const chars = Array.from(record?.w ?? props.headword);

  if (loading && !record && !moeEntry && !hakkaCertEntry) {
    return (
      <div className="min-h-[60vh] bg-paper-elevated px-4 py-16 text-center text-sm text-ink-muted">
        Loading…
      </div>
    );
  }

  if (!record) {
    return (
      <div className="min-h-[60vh] bg-paper-elevated">
        <div className="mx-auto max-w-[760px] px-4 py-12 space-y-6">
          {moeEntry || hakkaCertEntry ? (
            <>
              <header className="border-b border-paper-border pb-5">
                <h1 className="font-serif text-[46px] font-semibold leading-none tracking-tight text-ink sm:text-[54px]">
                  {moeEntry?.title ?? hakkaCertEntry!.title}
                </h1>
                <div className="mt-4">
                  <NotationPills notation={props.notation} setNotation={props.setNotation} />
                </div>
              </header>
              {moeEntry && (
                <MoeVerbatimSection
                  entry={moeEntry}
                  navigate={props.navigate}
                  notation={props.notation}
                  nlFuzzy={props.nlFuzzy}
                  requestedHeadword={props.headword}
                  showHeading
                />
              )}
              {hakkaCertEntry && (
                <div className={moeEntry ? "border-t border-paper-border pt-6" : ""}>
                  <HakkaCertVerbatimSection
                    entry={hakkaCertEntry}
                    navigate={props.navigate}
                    notation={props.notation}
                    nlFuzzy={props.nlFuzzy}
                    requestedHeadword={props.headword}
                    showHeading
                  />
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3 py-4">
              <h1 className="font-serif text-4xl font-semibold text-ink">{props.headword}</h1>
              <p className="text-sm text-ink-muted">{t.noResults}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeMeta = props.manifest.dialects.find((d) => d.slug === props.activeDialect);
  const activeReadings = record.d[props.activeDialect] ?? [];
  const primaryHpp = activeReadings[0]?.p ?? record.p;
  const displayPron = formatHppSequence(primaryHpp, props.notation, props.activeDialect, {
    nlFuzzy: props.nlFuzzy,
    toneValues: activeMeta?.toneValues,
  });

  const openCorrection = () =>
    props.openContribute({
      mode: "correction",
      headword: record.w,
      dialect: props.activeDialect,
      currentReading: primaryHpp,
    });

  const openNewGloss = () =>
    props.openContribute({
      mode: "new-gloss",
      headword: record.w,
      dialect: props.activeDialect,
      currentReading: primaryHpp,
    });

  const bibtex = `@misc{openhakka_dict_${encodeURIComponent(record.w).replace(/%/g, "")},
  author = {{OpenHakka / HakkaCL Contributors}},
  title = {${record.w} — OpenHakka Open Dictionary},
  year = {2026},
  url = {https://openhakka.com/word/${encodeURIComponent(record.w)}}
}`;

  const attestedDialects = props.manifest.dialects.filter((dm) => (record.d[dm.slug]?.length ?? 0) > 0);
  const displayExamples = (() => {
    const out: NonNullable<WordRecord["ex"]> = [];
    const seenWiktEn = new Set<string>();
    for (const ex of record.ex ?? []) {
      if (ex.src === "Wiktionary" && ex.en) {
        const key = ex.en.trim().toLowerCase();
        if (seenWiktEn.has(key)) continue;
        seenWiktEn.add(key);
      }
      out.push(ex);
    }
    return out;
  })();
  const hasExamples = displayExamples.length > 0;
  const hasRelated = (record.var?.length ?? 0) > 0 || (record.syn?.length ?? 0) > 0 || chars.length > 0;

  const allGlosses = record.gl ?? [];
  const hasGradeA = allGlosses.some((g) => g.grade === "A");
  const hasCoreZh = allGlosses.some((g) => Boolean(g.zh));
  const useMoeAsPrimary = Boolean(moeEntry) && !hasGradeA && !(locale !== "en" && hasCoreZh) && locale !== "en";

  const primaryGlosses = useMoeAsPrimary
    ? []
    : hasGradeA
      ? allGlosses.filter((g) => g.grade === "A")
      : locale !== "en" && hasCoreZh
        ? allGlosses.filter((g) => Boolean(g.zh))
        : allGlosses;
  const secondaryGlosses = useMoeAsPrimary
    ? allGlosses
    : hasGradeA
      ? allGlosses.filter((g) => g.grade !== "A")
      : locale !== "en" && hasCoreZh
        ? allGlosses.filter((g) => !g.zh)
        : [];
  const isEnOnlyView =
    !moeEntry &&
    !hakkaCertEntry &&
    locale !== "en" &&
    primaryGlosses.length > 0 &&
    !primaryGlosses.some((g) => Boolean(g.zh));

  return (
    <div className="min-h-[calc(100vh-150px)] bg-paper-elevated">
      <article className="mx-auto grid max-w-[1140px] gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[210px_1fr]">
          {/* OED-style Left Rail (scrolls naturally with main column) */}
          <aside className="hidden lg:block self-start space-y-6">
            <div>
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-seal">
                {t.tocLabel}
              </div>
              <nav className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
                <a href="#glosses" className="hover:text-ink transition-colors">
                  {t.glossTitle}
                </a>
                {hasExamples && (
                  <a href="#examples" className="hover:text-ink transition-colors">
                    {t.examplesTitle}
                  </a>
                )}
                {attestedDialects.length > 0 && (
                  <a href="#dialects" className="hover:text-ink transition-colors">
                    {t.dialectMatrixTitle}
                  </a>
                )}
                {hasRelated && (
                  <a href="#related" className="hover:text-ink transition-colors">
                    {t.charsBreakdown}
                  </a>
                )}
              </nav>
            </div>

            <div className="border-t border-paper-border pt-5 flex flex-col gap-2.5 text-xs text-ink-secondary">
              <button
                type="button"
                onClick={props.onToggleBookmark}
                className={`inline-flex items-center gap-2 text-left transition-colors ${
                  props.isBookmarked ? "font-medium text-seal" : "hover:text-ink"
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${props.isBookmarked ? "fill-current text-seal" : "text-ink-muted"}`}
                />
                {props.isBookmarked ? t.savedBookmark : t.saveBookmark}
              </button>
              <button
                type="button"
                onClick={() => props.sendToAnnotator(record.ex?.[0]?.hak || record.w)}
                className="inline-flex items-center gap-2 text-left hover:text-ink transition-colors"
              >
                <Type className="h-3.5 w-3.5 text-ink-muted" />
                {t.openInAnnotator}
              </button>
              <a
                href="https://ime.hakkacl.org"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 hover:text-ink transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                {t.tryInIme}
              </a>
              <button
                type="button"
                onClick={() => copyText("bib", bibtex)}
                className="inline-flex items-center gap-2 text-left hover:text-ink transition-colors"
              >
                {copiedKey === "bib" ? (
                  <Check className="h-3.5 w-3.5 text-malachite" />
                ) : (
                  <BookMarked className="h-3.5 w-3.5 text-ink-muted" />
                )}
                {copiedKey === "bib" ? t.copied : t.copyBibtex}
              </button>
              <button
                type="button"
                onClick={openCorrection}
                className="inline-flex items-center gap-2 text-seal hover:text-seal-hover transition-colors"
              >
                <Flag className="h-3.5 w-3.5" />
                {t.reportEntry}
              </button>
            </div>

            <div className="border-t border-paper-border pt-5">
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {t.externalRefsTitle}
              </div>
              <div className="flex flex-col gap-1.5 text-xs text-ink-secondary">
                <a
                  href={`https://www.moedict.tw/:${encodeURIComponent(record.w)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-seal transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                  {locale === "en" ? "Moedict (Hakka)" : locale === "zh-Hans" ? "萌典・客语" : "萌典・客語"}
                </a>
                <a
                  href="https://hakkadict.moe.edu.tw/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-seal transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                  {locale === "en" ? "Taiwan Hakka Dict" : locale === "zh-Hans" ? "台湾客语辞典" : "臺灣客語辭典"}
                </a>
                <a
                  href={`https://elearning.hakka.gov.tw/hakka/dictionary?keyword=${encodeURIComponent(record.w)}&mode=all`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-seal transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                  {locale === "en" ? "Hakka E-Learning" : locale === "zh-Hans" ? "哈客网络学院" : "哈客網路學院"}
                </a>
                <a
                  href={`https://zh.wiktionary.org/wiki/${encodeURIComponent(record.w)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-seal transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                  {locale === "en" ? "ZH Wiktionary" : locale === "zh-Hans" ? "中文维基词典" : "中文維基詞典"}
                </a>
              </div>
            </div>
          </aside>

          {/* Right Editorial Reading Column */}
          <div className="max-w-[760px] min-w-0 space-y-10">
            {/* Headword Masthead */}
            <header className="border-b border-paper-border pb-6">
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-serif text-[46px] font-semibold leading-none tracking-tight text-ink sm:text-[56px]">
                  {record.w}
                </h1>
                {record.s && record.s !== record.w && (
                  <span className="text-sm text-ink-muted">
                    （{locale === "en" ? "Simp." : "簡"}：{record.s}）
                  </span>
                )}
              </div>

              {/* Active reading + inline NotationPills */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-ink-muted">
                    {activeReadings.length > 0
                      ? activeMeta
                        ? formatDialectName(activeMeta, locale)
                        : props.activeDialect
                      : record.ps || (locale === "en" ? "Reference" : locale === "zh-Hans" ? "参考音" : "參考音")}
                  </span>
                  <span className="inline-flex items-baseline gap-0.5 text-[22px] leading-none">
                    <span className="text-paper-borderStrong">[</span>
                    <span className="font-ipa font-semibold text-seal">{displayPron}</span>
                    <span className="text-paper-borderStrong">]</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText("pron", displayPron)}
                    className="rounded-full p-1 text-ink-muted hover:bg-paper-warm hover:text-ink transition-colors"
                    title="Copy pronunciation"
                  >
                    {copiedKey === "pron" ? (
                      <Check className="h-3.5 w-3.5 text-malachite" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {props.notation !== "hpp" && (
                    <span className="font-mono text-xs text-ink-muted">{primaryHpp}</span>
                  )}
                </div>

                <NotationPills notation={props.notation} setNotation={props.setNotation} />
              </div>

              {/* Moedict-style single-line clickable multi-dialect strip */}
              {attestedDialects.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-paper-border/60 pt-3">
                  {attestedDialects.map((dm) => {
                    const first = record.d[dm.slug]?.[0]?.p ?? "";
                    const active = dm.slug === props.activeDialect;
                    const shortLabel = formatShortDialectTag(dm.slug, dm.nameEn, locale);
                    return (
                      <button
                        key={dm.slug}
                        type="button"
                        onClick={() => props.setActiveDialect(dm.slug)}
                        className="inline-flex items-center gap-1.5 text-left transition-opacity hover:opacity-80"
                      >
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                            active
                              ? "bg-seal text-white"
                              : "bg-paper-warm text-ink-secondary"
                          }`}
                        >
                          {shortLabel}
                        </span>
                        <span
                          className={`font-ipa text-[14px] ${
                            active ? "font-semibold text-seal" : "text-ink"
                          }`}
                        >
                          {formatHppSequence(first, props.notation, dm.slug, {
                            nlFuzzy: props.nlFuzzy,
                            toneValues: dm.toneValues,
                          })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Mobile-only entry actions */}
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-secondary lg:hidden">
                <button
                  type="button"
                  onClick={props.onToggleBookmark}
                  className={`inline-flex items-center gap-1 ${props.isBookmarked ? "font-medium text-seal" : "hover:text-ink"}`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${props.isBookmarked ? "fill-current" : ""}`} />
                  {props.isBookmarked ? t.savedBookmark : t.saveBookmark}
                </button>
                <button
                  type="button"
                  onClick={() => props.sendToAnnotator(record.ex?.[0]?.hak || record.w)}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <Type className="h-3.5 w-3.5" />
                  {t.openInAnnotator}
                </button>
                <button
                  type="button"
                  onClick={() => copyText("bib", bibtex)}
                  className="inline-flex items-center gap-1 hover:text-ink"
                >
                  <BookMarked className="h-3.5 w-3.5" />
                  {copiedKey === "bib" ? t.copied : t.copyBibtex}
                </button>
                <button
                  type="button"
                  onClick={openCorrection}
                  className="inline-flex items-center gap-1 text-seal"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {t.reportEntry}
                </button>
              </div>
            </header>

            {/* Layered Glosses — OED Hanging Numbers (zero nested boxes) */}
            <section id="glosses" className="scroll-mt-24">
              <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {t.glossTitle}
              </h2>

              {primaryGlosses.length > 0 || moeEntry || hakkaCertEntry ? (
                <div className="mt-5 space-y-5">
                  {primaryGlosses.map((gl, idx) => (
                    <div
                      key={`${gl.src}-${idx}`}
                      className="grid grid-cols-[26px_1fr] gap-2"
                    >
                      <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                        {idx + 1}.
                      </span>
                      <div className="space-y-1">
                        {(gl.pos || gl.reg || (!gl.zh && gl.en && locale !== "en")) && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {gl.pos && (
                              <span className="rounded border border-paper-borderStrong px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                                {gl.pos}
                              </span>
                            )}
                            {gl.reg && (
                              <span className="rounded border border-paper-border px-1.5 py-0.5 text-[10px] text-ink-muted">
                                {gl.reg}
                              </span>
                            )}
                            {!gl.zh && gl.en && locale !== "en" && (
                              <span className="rounded bg-paper-warm px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                EN
                              </span>
                            )}
                          </div>
                        )}
                        {gl.zh && (
                          <p className="text-[16px] leading-relaxed text-ink">{gl.zh}</p>
                        )}
                        {gl.en && (
                          <p
                            className={`leading-relaxed ${
                              gl.zh || locale === "en"
                                ? "text-[14px] text-ink-secondary"
                                : "text-[15px] text-ink-secondary"
                            }`}
                          >
                            {gl.en}
                          </p>
                        )}
                        {gl.note && (
                          <p className="text-xs text-seal">
                            {locale === "en" ? "Note: " : locale === "zh-Hans" ? "注：" : "註："}
                            {gl.note}
                          </p>
                        )}
                        <div className="pt-0.5 text-[11px] text-ink-muted">
                          {gl.src} · <span className="font-mono">{gl.license}</span>
                          {gl.via && (
                            <>
                              {" · "}
                              {locale === "en" ? "variant “" : locale === "zh-Hans" ? "异形词「" : "異形詞「"}
                              <button
                                type="button"
                                onClick={() => props.navigate(`/word/${encodeURIComponent(gl.via!)}`)}
                                className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                              >
                                {gl.via}
                              </button>
                              {locale === "en" ? "”" : "」"}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  {moeEntry && (
                    <div className={primaryGlosses.length > 0 ? "border-t border-paper-border/60 pt-5" : ""}>
                      <MoeVerbatimSection
                        entry={moeEntry}
                        navigate={props.navigate}
                        notation={props.notation}
                        nlFuzzy={props.nlFuzzy}
                        requestedHeadword={record.w}
                      />
                    </div>
                  )}

                  {hakkaCertEntry && (
                    <div
                      className={
                        primaryGlosses.length > 0 || moeEntry
                          ? "border-t border-paper-border/60 pt-5"
                          : ""
                      }
                    >
                      <HakkaCertVerbatimSection
                        entry={hakkaCertEntry}
                        navigate={props.navigate}
                        notation={props.notation}
                        nlFuzzy={props.nlFuzzy}
                        requestedHeadword={record.w}
                        showHeading={primaryGlosses.length === 0 && !moeEntry}
                      />
                    </div>
                  )}

                  {isEnOnlyView && t.enOnlyNote && (
                    <p className="pl-[34px] text-xs text-ink-muted">
                      <button
                        type="button"
                        onClick={openNewGloss}
                        className="underline decoration-paper-borderStrong underline-offset-4 hover:text-seal hover:decoration-seal transition-colors"
                      >
                        {t.enOnlyNote}
                      </button>
                    </p>
                  )}

                  {record.md && record.md.length > 0 && (
                    <div className="border-t border-paper-border/60 pt-3 text-xs text-ink-muted">
                      <span>
                        {locale === "en" ? "Mandarin: " : locale === "zh-Hans" ? "普通话对应：" : "普通話對應："}
                      </span>
                      {record.md.map((m, i) => (
                        <span key={m} className="text-ink-secondary">
                          {i > 0 && " · "}
                          {m}
                        </span>
                      ))}
                    </div>
                  )}

                  {secondaryGlosses.length > 0 && (
                    <div className="border-t border-paper-border/60 pt-3">
                      <button
                        type="button"
                        onClick={() => setShowSecondary((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-seal transition-colors"
                      >
                        {showSecondary ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>{t.otherRefsLabel(secondaryGlosses.length)}</span>
                      </button>

                      {showSecondary && (
                        <div className="mt-3 space-y-3 pl-5 text-sm">
                          {secondaryGlosses.map((gl, idx) => (
                            <div key={`sec-${gl.src}-${idx}`} className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                                <span className="font-medium text-ink-secondary">{gl.src}</span>
                                <span className="font-mono text-[10px]">{gl.license}</span>
                                {gl.via && (
                                  <span>
                                    {locale === "en" ? "variant “" : locale === "zh-Hans" ? "异形词「" : "異形詞「"}
                                    <button
                                      type="button"
                                      onClick={() => props.navigate(`/word/${encodeURIComponent(gl.via!)}`)}
                                      className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                                    >
                                      {gl.via}
                                    </button>
                                    {locale === "en" ? "”" : "」"}
                                  </span>
                                )}
                                {gl.pos && (
                                  <span className="rounded border border-paper-border px-1 py-0 text-[10px]">
                                    {gl.pos}
                                  </span>
                                )}
                              </div>
                              {gl.zh && <p className="text-ink-secondary leading-relaxed">{gl.zh}</p>}
                              {gl.en && <p className="text-ink-secondary/90 leading-relaxed">{gl.en}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-4 flex flex-wrap items-center gap-3 text-sm text-ink-muted">
                  <span>{t.noGlossYet}</span>
                  <button
                    type="button"
                    onClick={openNewGloss}
                    className="text-xs text-seal underline decoration-paper-borderStrong underline-offset-4 hover:decoration-seal"
                  >
                    {t.reviewSubmit}
                  </button>
                </p>
              )}
            </section>

            {/* Corpus & Curated Examples */}
            {hasExamples && (
              <section id="examples" className="scroll-mt-24">
                <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.examplesTitle}
                </h2>
                <div className="mt-5 space-y-5">
                  {displayExamples.map((ex, i) => {
                    const exText = locale === "zh-Hans" && ex.hakS ? ex.hakS : ex.hak;
                    return (
                    <blockquote
                      key={i}
                      className="border-l-2 border-paper-borderStrong pl-4 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-serif text-[18px] leading-relaxed text-ink">
                          {exText}
                        </p>
                        <button
                          type="button"
                          onClick={() => props.sendToAnnotator(exText)}
                          className="mt-1 shrink-0 text-[11px] text-ink-muted hover:text-seal transition-colors"
                          title={t.openInAnnotator}
                        >
                          {t.navAnnotate} ↗
                        </button>
                      </div>
                      {ex.zh && <p className="text-sm text-ink-secondary">{ex.zh}</p>}
                      {ex.en && <p className="text-xs italic text-ink-muted">{ex.en}</p>}
                      <footer className="pt-0.5 font-mono text-[10px] text-ink-muted">
                        {ex.src}
                      </footer>
                    </blockquote>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 10+1 Core Dialect Matrix — Flat jyut.net Hairline Table */}
            {attestedDialects.length > 0 && (
            <section id="dialects" className="scroll-mt-24">
              <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {t.dialectMatrixTitle}
              </h2>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-paper-border text-[11px] text-ink-muted">
                      <th className="py-2.5 pr-4 font-medium">
                        {locale === "en" ? "Dialect" : "方言腔"}
                      </th>
                      <th className="py-2.5 pr-4 font-medium">
                        {locale === "en" ? "Reading" : locale === "zh-Hans" ? "读音" : "讀音"}
                      </th>
                      <th className="py-2.5 font-medium">
                        {locale === "en" ? "Notes" : locale === "zh-Hans" ? "备注" : "備註"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-border/70">
                    {attestedDialects.map((dm) => {
                      const list = record.d[dm.slug]!;
                      const active = dm.slug === props.activeDialect;
                      return (
                        <tr
                          key={dm.slug}
                          onClick={() => props.setActiveDialect(dm.slug)}
                          className={`cursor-pointer transition-colors ${
                            active ? "bg-seal-soft/50" : "hover:bg-paper"
                          }`}
                        >
                          <td className="py-3 pr-4 font-medium text-ink whitespace-nowrap">
                            {formatDialectName(dm, locale)}
                          </td>
                          <td className="py-3 pr-4 font-ipa text-[15px] text-seal">
                            {list
                              .map((r) =>
                                formatHppSequence(r.p, props.notation, dm.slug, {
                                  nlFuzzy: props.nlFuzzy,
                                  toneValues: dm.toneValues,
                                }),
                              )
                              .join(" / ")}
                          </td>
                          <td className="py-3 text-xs text-ink-secondary">
                            {list
                              .map((r) => [r.s, r.n].filter(Boolean).join(" · "))
                              .filter(Boolean)
                              .join(" | ")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            )}

            {/* Cross-dialect Synsets & Character Breakdown */}
            {hasRelated && (
              <section id="related" className="scroll-mt-24 border-t border-paper-border pt-6 space-y-6">
                {record.var && record.var.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      {t.variantsTitle}
                    </h2>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {record.var.map((vr) => (
                        <button
                          key={vr}
                          type="button"
                          onClick={() => props.navigate(`/word/${encodeURIComponent(vr)}`)}
                          className="font-serif text-xl text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                        >
                          {vr}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {record.syn && record.syn.length > 0 && (
                  <div>
                    <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      {t.synsetTitle}
                    </h2>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {record.syn.map((sib) => (
                        <button
                          key={sib}
                          type="button"
                          onClick={() => props.navigate(`/word/${encodeURIComponent(sib)}`)}
                          className="font-serif text-xl text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                        >
                          {sib}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    {t.charsBreakdown}
                  </h2>
                  <div className="flex flex-wrap gap-2.5">
                    {chars.map((ch, idx) => (
                      <button
                        key={`${ch}-${idx}`}
                        type="button"
                        onClick={() =>
                          props.navigate(
                            `/char/${encodeURIComponent(ch)}?from=${encodeURIComponent(record.w)}`,
                          )
                        }
                        className="group flex flex-col items-center rounded-lg border border-paper-border bg-paper px-4 py-2.5 transition-colors hover:border-seal/50"
                      >
                        <span className="font-serif text-2xl text-ink group-hover:text-seal transition-colors">
                          {ch}
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] text-ink-muted">
                          U+{ch.codePointAt(0)?.toString(16).toUpperCase()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </div>
        </article>
      </div>
  );
}
