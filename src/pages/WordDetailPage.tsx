import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import type {
  HakkaCertEntry,
  HistLexEntry,
  Manifest,
  MoeEntry,
  NotationMode,
  SourceId,
  WordRecord,
} from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { useAnnounce } from "../engine/a11y";
import { CiteModal } from "../components/CiteModal";
import { SourceInfoButton } from "../components/SourceInfoButton";
import { SourceInfoModal } from "../components/SourceInfoModal";
import { uniqueSources, type SourceInfoSelection } from "../engine/sourceRegistry";
import { resolveSourceAttribution } from "../engine/provenance";
import { copyToClipboard } from "../engine/clipboard";
import {
  loadHakkaCertEntry,
  loadHistLexEntry,
  loadMoeEntry,
  loadWordRecord,
} from "../engine/dataLoader";
import { extractHanChars, resolveGlossLayers } from "../engine/entryHelpers";
import { formatHppSequence } from "../engine/phonology";
import { searchClient } from "../engine/searchClient";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { DictSourceBlock } from "../components/DictSourceBlock";
import { AppLink } from "../components/AppLink";
import { btnClass } from "../components/ui/controls";
import { EntryLayout, EntryMasthead, type EntryTocItem } from "../components/EntryShell";
import { HakkaCertVerbatimSection } from "../components/HakkaCertVerbatimSection";
import { HistLexVerbatimSection } from "../components/HistLexVerbatimSection";
import { MoeVerbatimSection } from "../components/MoeVerbatimSection";
import { NotationPills } from "../components/NotationPills";

interface Props {
  headword: string;
  manifest: Manifest;
  coreCharsReady: boolean;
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

function formatDialectNoteSources(
  list: Array<{ s?: string; n?: string }>,
  locale: string,
): string {
  const mapSource = (raw: string): string => {
    const t = raw.trim().replace(/\s+/g, "");
    if (!t) return "";
    if (t === "to-hakka標準惠陽" || t === "to-hakka") {
      return locale === "en"
        ? "HakkaCL Huiyang Standard"
        : locale === "zh-Hans"
          ? "HakkaCL 标准惠阳音系"
          : "HakkaCL 標準惠陽音系";
    }
    if (t === "詞典") {
      return locale === "en"
        ? "Core lexicon"
        : locale === "zh-Hans"
          ? "核心客语词典"
          : "核心客語詞典";
    }
    if (t === "HKILANG詞表") {
      return locale === "en"
        ? "HKILANG glossary"
        : locale === "zh-Hans"
          ? "香港客拼词表（HKILANG）"
          : "香港客拼詞表（HKILANG）";
    }
    if (locale === "en") {
      return raw
        .trim()
        .replace(/寶安腔辭典/g, "Bao'an Dict")
        .replace(/梅縣方言詞典/g, "Meixian Dict")
        .replace(/梅縣/g, "Meixian")
        .replace(/長汀詞典/g, "Changting Dict")
        .replace(/長汀/g, "Changting")
        .replace(/興寧/g, "Xingning")
        .replace(/五華/g, "Wuhua")
        .replace(/大埔/g, "Dabu")
        .replace(/惠陽/g, "Huiyang")
        .replace(/惠東/g, "Huidong")
        .replace(/香港新界/g, "HK New Territories")
        .replace(/確定/g, "verified")
        .replace(/存疑/g, "uncertain");
    }
    if (locale === "zh-Hans") {
      return raw
        .trim()
        .replace(/寶/g, "宝")
        .replace(/辭/g, "辞")
        .replace(/詞/g, "词")
        .replace(/縣/g, "县")
        .replace(/長/g, "长")
        .replace(/興/g, "兴")
        .replace(/寧/g, "宁")
        .replace(/華/g, "华")
        .replace(/陽/g, "阳")
        .replace(/東/g, "东")
        .replace(/確/g, "确")
        .replace(/讀/g, "读")
        .replace(/語/g, "语")
        .replace(/標準/g, "标准");
    }
    return raw.trim();
  };
  const mapNote = (raw: string): string => {
    const t = raw.trim();
    if (!t) return "";
    if (locale === "en") {
      return t
        .replace(/又讀/g, "alt. reading")
        .replace(/文讀/g, "literary")
        .replace(/白讀/g, "colloquial")
        .replace(/確定/g, "verified")
        .replace(/存疑/g, "uncertain");
    }
    if (locale === "zh-Hans") {
      return t.replace(/讀/g, "读").replace(/確/g, "确").replace(/異/g, "异").replace(/舊/g, "旧");
    }
    return t;
  };
  const notesBySource = new Map<string, Set<string>>();
  for (const r of list) {
    const src = r.s ? mapSource(r.s) : "";
    const note = r.n ? mapNote(r.n) : "";
    const key = src || note;
    if (!key) continue;
    if (src) {
      let set = notesBySource.get(src);
      if (!set) {
        set = new Set<string>();
        notesBySource.set(src, set);
      }
      if (note) set.add(note);
    } else if (!notesBySource.has(note)) {
      notesBySource.set(note, new Set<string>());
    }
  }
  const parts: string[] = [];
  for (const [src, notes] of notesBySource.entries()) {
    parts.push(notes.size > 0 ? `${src} · ${Array.from(notes).join("、")}` : src);
  }
  return parts.join(" | ");
}

export function WordDetailPage(props: Props) {
  const { t, locale } = useI18n();
  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;
  const announce = useAnnounce();
  const [record, setRecord] = useState<WordRecord | null>(null);
  const [moeEntry, setMoeEntry] = useState<MoeEntry | null>(null);
  const [hakkaCertEntry, setHakkaCertEntry] = useState<HakkaCertEntry | null>(null);
  const [histLexEntry, setHistLexEntry] = useState<HistLexEntry | null>(null);
  const [charReadings, setCharReadings] = useState<Record<string, string[]>>({});
  const [charReadingSources, setCharReadingSources] = useState<Array<"to-hakka" | "char">>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailedKey, setCopyFailedKey] = useState<string | null>(null);
  const [showSecondary, setShowSecondary] = useState(false);
  const [citeOpen, setCiteOpen] = useState(false);
  const [sourceInfo, setSourceInfo] = useState<SourceInfoSelection | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setShowSecondary(false);
    setCiteOpen(false);
    setSourceInfo(null);
    setRecord(null);
    setMoeEntry(null);
    setHakkaCertEntry(null);
    setHistLexEntry(null);
    setCharReadings({});
    setCharReadingSources([]);
    Promise.all([
      loadWordRecord(props.headword).catch(() => null),
      loadMoeEntry(props.headword).catch(() => null),
      loadHakkaCertEntry(props.headword).catch(() => null),
      loadHistLexEntry(props.headword).catch(() => null),
    ]).then(([rec, moe, cert, hist]) => {
      if (alive) {
        setRecord(rec);
        setMoeEntry(moe);
        setHakkaCertEntry(cert);
        setHistLexEntry(hist);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [props.headword]);

  const chars = extractHanChars(record?.w ?? props.headword);
  const citationReleases = {
    cldf: props.manifest.cldfRelease,
    toHakka: props.manifest.toHakkaRelease,
    charTables: props.manifest.charTablesRelease,
    wordTables: props.manifest.wordTablesRelease,
    glossary: props.manifest.glossaryRelease,
    histDicts: props.manifest.histDictsRelease,
    histDictsVersions: props.manifest.histDictsVersions,
  };

  useEffect(() => {
    let alive = true;
    if (!props.coreCharsReady || !record || chars.length === 0) {
      setCharReadings({});
      setCharReadingSources([]);
      return;
    }
    Promise.all([
      searchClient.getCharReadings(chars, props.activeDialect),
      Promise.all(chars.map((ch) => searchClient.getChar(ch))),
    ])
      .then(([map, charRecords]) => {
        if (!alive) return;
        setCharReadings(map);
        const sources = new Set<"to-hakka" | "char">();
        chars.forEach((ch, index) => {
          if (!map[ch]?.length) return;
          if (props.activeDialect === "huiyang") {
            sources.add("to-hakka");
            return;
          }
          const coreRecord = charRecords[index];
          if ((coreRecord?.r?.[props.activeDialect]?.length ?? 0) > 0) {
            sources.add("char");
          } else if ((coreRecord?.r?.huiyang?.length ?? 0) > 0) {
            sources.add("to-hakka");
          }
        });
        setCharReadingSources(Array.from(sources));
      })
      .catch(() => {
        if (alive) {
          setCharReadings({});
          setCharReadingSources([]);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.w, props.activeDialect, props.coreCharsReady]);

  const copyText = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopyFailedKey(null);
      setCopiedKey(key);
      announce(t.copied);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } else {
      setCopiedKey(null);
      setCopyFailedKey(key);
      announce(t.copyFailed);
      window.setTimeout(() => setCopyFailedKey(null), 2600);
    }
  };

  if (loading && !record && !moeEntry && !hakkaCertEntry && !histLexEntry) {
    return (
      <div className="min-h-[60vh] bg-paper-elevated px-4 py-16 text-center text-sm text-ink-muted">
        {t.loadingGeneric}
      </div>
    );
  }

  if (!record) {
    const fallbackTitle = moeEntry?.title ?? hakkaCertEntry?.title ?? histLexEntry?.title ?? props.headword;
    const hasVerbatim = Boolean(moeEntry || hakkaCertEntry || histLexEntry);
    const fbCitationOpts = {
      key: `openhakka_dict_${encodeURIComponent(fallbackTitle).replace(/%/g, "")}`,
      title: fallbackTitle,
      path: `/word/${encodeURIComponent(fallbackTitle)}`,
      builtAt: props.manifest.builtAt,
      sources: {
        hasCoreRecord: false,
        hasMoe: Boolean(moeEntry),
        hasHakkaCert: Boolean(hakkaCertEntry),
        histLexSources: histLexEntry?.sources.map((s) => s.src) ?? [],
      },
      releases: citationReleases,
    };
    const fbToc: EntryTocItem[] = hasVerbatim
      ? [
          ...(moeEntry ? [{ id: "moe", label: t.moeRefTitle }] : []),
          ...(hakkaCertEntry ? [{ id: "hakka-cert", label: locale === "en" ? "Hakka Cert" : locale === "zh-Hans" ? "客语认证" : "客語認證" }] : []),
          ...(histLexEntry ? [{ id: "hist-lex", label: locale === "en" ? "Historical" : locale === "zh-Hans" ? "历史辞书" : "歷史辭書" }] : []),
        ]
      : [];
    return (
      <>
      <EntryLayout
        tocItems={fbToc}
        isBookmarked={props.isBookmarked}
        onToggleBookmark={props.onToggleBookmark}
        onSendToAnnotator={() => props.sendToAnnotator(fallbackTitle)}
        onOpenCite={() => setCiteOpen(true)}
        reportLabel={hasVerbatim ? t.reportEntry : locale === "en" ? "Contribute word" : locale === "zh-Hans" ? "贡献新词" : "貢獻新詞"}
        onReport={() =>
          props.openContribute({
            mode: hasVerbatim ? "new-gloss" : "new-word",
            headword: props.headword,
            dialect: props.activeDialect,
          })
        }
      >
        <div className="space-y-6">
          {hasVerbatim ? (
            <>
              <header className="border-b border-paper-border pb-5">
                <h1 className="font-serif text-[46px] font-semibold leading-none tracking-tight text-ink sm:text-[54px]">
                  {fallbackTitle}
                </h1>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <NotationPills notation={props.notation} setNotation={props.setNotation} />
                  <AppLink
                    to="/"
                    onNavigate={props.navigate}
                    className="text-xs text-ink-muted underline decoration-paper-borderStrong underline-offset-4 hover:text-seal"
                  >
                    {t.backToDict}
                  </AppLink>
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
                  onOpenCite={() => setCiteOpen(true)}
                  citationOpts={fbCitationOpts}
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
                    onOpenCite={() => setCiteOpen(true)}
                    citationOpts={fbCitationOpts}
                  />
                </div>
              )}
              {histLexEntry && (
                <div className={moeEntry || hakkaCertEntry ? "border-t border-paper-border pt-6" : ""}>
                  <HistLexVerbatimSection
                    entry={histLexEntry}
                    navigate={props.navigate}
                    notation={props.notation}
                    nlFuzzy={props.nlFuzzy}
                    collapseExtra={Boolean(moeEntry || hakkaCertEntry)}
                    requestedHeadword={props.headword}
                    onOpenCite={() => setCiteOpen(true)}
                    citationOpts={fbCitationOpts}
                  />
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4 py-6">
              <h1 className="font-serif text-4xl font-semibold text-ink">{props.headword}</h1>
              <p className="text-sm text-ink-secondary">{t.noResults}</p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => props.navigate("/")}
                  className={btnClass("secondary", "lg")}
                >
                  {t.backToDict}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    props.openContribute({
                      mode: "new-word",
                      headword: props.headword,
                      dialect: props.activeDialect,
                    })
                  }
                  className={btnClass("primary", "lg")}
                >
                  {locale === "en" ? "Contribute this word" : locale === "zh-Hans" ? "贡献这个词条" : "貢獻這個詞條"}
                </button>
              </div>
            </div>
          )}
        </div>
      </EntryLayout>
      <CiteModal
        open={citeOpen}
        onClose={() => setCiteOpen(false)}
        citationOpts={fbCitationOpts}
      />
      </>
    );
  }

  const activeMeta = props.manifest.dialects.find((d) => d.slug === props.activeDialect);
  const huiyangMeta = props.manifest.dialects.find((d) => d.slug === "huiyang");
  const activeReadings = record.d[props.activeDialect] ?? [];
  const primaryHpp = activeReadings[0]?.p ?? record.p;
  const mastheadReadings =
    activeReadings.length > 0
      ? activeReadings.map((r) => ({
          raw: r.p,
          display: formatHppSequence(r.p, props.notation, props.activeDialect, {
            nlFuzzy: props.nlFuzzy,
            toneValues: activeMeta?.toneValues,
          }),
        }))
      : primaryHpp
        ? [
            {
              raw: primaryHpp,
              display: formatHppSequence(primaryHpp, props.notation, "huiyang", {
                nlFuzzy: props.nlFuzzy,
                toneValues: huiyangMeta?.toneValues,
              }),
            },
          ]
        : [];
  const mastheadReadingSources = uniqueSources(
    activeReadings.length > 0
      ? activeReadings.map((reading) => reading.sourceId)
      : record.provenance.referenceReading
        ? [record.provenance.referenceReading]
        : [],
  );
  const copyPronText = mastheadReadings.map((r) => r.display).join(" / ");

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
  const recordProvenanceSources = Array.from(
    new Set<SourceId>([
      ...record.provenance.headword,
      ...(record.provenance.referenceReading ? [record.provenance.referenceReading] : []),
      ...(record.provenance.conceptId ? [record.provenance.conceptId] : []),
      ...Object.values(record.d).flatMap((rows) => rows.map((row) => row.sourceId)),
      ...(record.gl ?? []).map((gloss) => gloss.sourceId),
      ...displayExamples.map((example) => example.sourceId),
      ...(record.md ?? []).flatMap((value) => value.sources),
      ...(record.syn ?? []).flatMap((value) => value.sources),
    ]),
  );

  const citationOpts = {
    key: `openhakka_dict_${encodeURIComponent(record.w).replace(/%/g, "")}`,
    title: record.w,
    path: `/word/${encodeURIComponent(record.w)}`,
    builtAt: props.manifest.builtAt,
    sources: {
      hasCoreRecord: true,
      glossSources: (record.gl ?? []).map((g) => g.src),
      exampleSources: displayExamples.map((e) => e.src),
      provenanceSources: recordProvenanceSources,
      hasMoe: Boolean(moeEntry),
      hasHakkaCert: Boolean(hakkaCertEntry),
      histLexSources: histLexEntry?.sources.map((s) => s.src) ?? [],
      hasHkilang: Boolean(record.d["hongkong-newterritories"]?.length),
      usesToHakka:
        (record.d["huiyang"]?.length ?? 0) > 0 || charReadingSources.includes("to-hakka"),
      usesCharTables: charReadingSources.includes("char"),
      usesWordTables: Object.entries(record.d).some(
        ([slug, readings]) => slug !== "huiyang" && readings.length > 0,
      ),
    },
    releases: citationReleases,
  };
  const hasExamples = displayExamples.length > 0;
  const hasRelated = (record.var?.length ?? 0) > 0 || (record.syn?.length ?? 0) > 0 || chars.length > 0;

  const { primaryGlosses, secondaryGlosses, isEnOnlyView, hasSubstantiveGloss } =
    resolveGlossLayers({
      glosses: record.gl ?? [],
      moeEntry,
      hakkaCertEntry,
      locale,
      preferVerbatimOverUnverified: false,
    });

  // Section-level attribution: one control per content block, never one per value.
  const mdSources = uniqueSources((record.md ?? []).flatMap((value) => value.sources));
  const synSources = uniqueSources((record.syn ?? []).flatMap((value) => value.sources));
  const exampleSources = uniqueSources(displayExamples.map((example) => example.sourceId));
  const secondaryGlossSources = uniqueSources(
    secondaryGlosses.map((gloss) => gloss.sourceId),
  );
  const dialectReadingSources = uniqueSources(
    attestedDialects.flatMap((dm) =>
      (record.d[dm.slug] ?? []).map((reading) => reading.sourceId),
    ),
  );

  const dialectsFirst = !hasSubstantiveGloss && attestedDialects.length > 0;

  const tocItems: EntryTocItem[] = [];
  if (dialectsFirst) {
    tocItems.push({ id: "dialects", label: t.dialectMatrixTitle });
    tocItems.push({ id: "glosses", label: t.glossTitle });
  } else {
    tocItems.push({ id: "glosses", label: t.glossTitle });
  }
  if (hasExamples) tocItems.push({ id: "examples", label: t.examplesTitle });
  if (!dialectsFirst && attestedDialects.length > 0) {
    tocItems.push({ id: "dialects", label: t.dialectMatrixTitle });
  }
  if (hasRelated) tocItems.push({ id: "related", label: t.charsBreakdown });

  const externalLinksContent = (
    <div>
      <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
        {t.externalRefsTitle}
      </div>
      <div className="flex flex-col gap-1.5 text-xs text-ink-secondary">
        <a
          href={`https://www.moedict.tw/:${encodeURIComponent(record.w)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-seal"
        >
          <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          {locale === "en" ? "Moedict (Hakka)" : locale === "zh-Hans" ? "萌典・客语" : "萌典・客語"}
        </a>
        <a
          href="https://hakkadict.moe.edu.tw/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-seal"
        >
          <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          {locale === "en" ? "Taiwan Hakka Dict" : locale === "zh-Hans" ? "台湾客语辞典" : "臺灣客語辭典"}
        </a>
        <a
          href={`https://elearning.hakka.gov.tw/hakka/dictionary?keyword=${encodeURIComponent(record.w)}&mode=all`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-seal"
        >
          <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          {locale === "en" ? "Hakka E-Learning" : locale === "zh-Hans" ? "哈客网络学院" : "哈客網路學院"}
        </a>
        <a
          href={`https://www.syndict.com/ci?q=${encodeURIComponent(record.w)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-seal"
        >
          <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          {locale === "en" ? "SynDict" : "薪典"}
        </a>
        <a
          href={`https://zh.wiktionary.org/wiki/${encodeURIComponent(record.w)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 transition-colors hover:text-seal"
        >
          <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
          {locale === "en" ? "ZH Wiktionary" : locale === "zh-Hans" ? "中文维基词典" : "中文維基詞典"}
        </a>
      </div>
    </div>
  );

  const primaryGroups: Array<{
    src: string;
    license: string;
    sourceIds: SourceId[];
    items: typeof primaryGlosses;
  }> = [];
  for (const gl of primaryGlosses) {
    const existing = primaryGroups.find(
      (g) => g.src === gl.src && g.license === gl.license,
    );
    if (existing) {
      existing.items.push(gl);
      existing.sourceIds = uniqueSources([...existing.sourceIds, gl.sourceId]);
    } else {
      primaryGroups.push({
        src: gl.src,
        license: gl.license,
        sourceIds: [gl.sourceId],
        items: [gl],
      });
    }
  }

  const glossesSection = (
    <section id="glosses" className="scroll-mt-24">
      <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
        {t.glossTitle}
      </h2>

      {primaryGroups.length > 0 || moeEntry || hakkaCertEntry || histLexEntry ? (
        <div className="mt-5 space-y-5">
          {primaryGroups.map((group, gIdx) => {
            const showNum = group.items.length > 1;
            const sharedVia =
              group.items.length > 0 &&
              group.items[0].via &&
              group.items.every((it) => it.via === group.items[0].via)
                ? group.items[0].via
                : undefined;

            const srcAttr = resolveSourceAttribution(group.src, locale, record.w);

            const meta = (
              <>
                {sharedVia && (
                  <>
                    <span>
                      {locale === "en"
                        ? "variant “"
                        : locale === "zh-Hans"
                          ? "异形词「"
                          : "異形詞「"}
                      <button
                        type="button"
                        onClick={() => props.navigate(`/word/${encodeURIComponent(sharedVia)}`)}
                        className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                      >
                        {sharedVia}
                      </button>
                      {locale === "en" ? "”" : "」"}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="font-mono">{group.license}</span>
              </>
            );

            return (
              <DictSourceBlock
                key={`${group.src}-${group.license}-${gIdx}`}
                title={
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {srcAttr.label}
                    <SourceInfoButton
                      sources={group.sourceIds}
                      context={l("釋義", "释义", "Gloss")}
                      onOpen={setSourceInfo}
                    />
                  </span>
                }
                meta={meta}
                separated={gIdx > 0}
              >
                <div className="space-y-3.5">
                  {group.items.map((gl, idx) => {
                    const body = (
                      <div className="space-y-1.5">
                        {gl.zh ? (
                          <div className="text-[16px] leading-relaxed text-ink">
                            {gl.pos && (
                              <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[11px] font-medium leading-none text-ink-secondary">
                                {gl.pos}
                              </span>
                            )}
                            {gl.reg && (
                              <span className="mr-2 inline-block rounded border border-paper-border px-1.5 py-0.5 align-middle text-[11px] leading-none text-ink-muted">
                                {gl.reg}
                              </span>
                            )}
                            {gl.lang === "hak" && (
                              <span className="mr-2 inline-block rounded border border-malachite/40 bg-malachite/10 px-1.5 py-0.5 align-middle text-[11px] font-medium leading-none text-malachite">
                                {locale === "en" ? "Hakka" : "客文"}
                              </span>
                            )}
                            <span>{gl.zh}</span>
                          </div>
                        ) : (
                          gl.en && (
                            <div
                              className={`leading-relaxed ${
                                locale === "en"
                                  ? "text-[16px] text-ink"
                                  : "text-[15px] text-ink-secondary"
                              }`}
                            >
                              {gl.pos && (
                                <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[11px] font-medium leading-none text-ink-secondary">
                                  {gl.pos}
                                </span>
                              )}
                              {gl.reg && (
                                <span className="mr-2 inline-block rounded border border-paper-border px-1.5 py-0.5 align-middle text-[11px] leading-none text-ink-muted">
                                  {gl.reg}
                                </span>
                              )}
                              {locale !== "en" && (
                                <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle font-mono text-[11px] font-medium leading-none text-ink-secondary">
                                  EN
                                </span>
                              )}
                              <span>{gl.en}</span>
                            </div>
                          )
                        )}
                        {gl.zh && gl.en && (
                          <p className="text-[14px] leading-relaxed text-ink-secondary">{gl.en}</p>
                        )}
                        {gl.note && (
                          <p className="text-xs text-seal">
                            {locale === "en" ? "Note: " : locale === "zh-Hans" ? "注：" : "註："}
                            {gl.note}
                          </p>
                        )}
                        {!sharedVia && gl.via && (
                          <p className="text-[11px] text-ink-muted">
                            {locale === "en"
                              ? "variant “"
                              : locale === "zh-Hans"
                                ? "异形词「"
                                : "異形詞「"}
                            <button
                              type="button"
                              onClick={() => props.navigate(`/word/${encodeURIComponent(gl.via!)}`)}
                              className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                            >
                              {gl.via}
                            </button>
                            {locale === "en" ? "”" : "」"}
                          </p>
                        )}
                      </div>
                    );

                    return showNum ? (
                      <div key={idx} className="grid grid-cols-[24px_1fr] gap-2">
                        <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                          {idx + 1}.
                        </span>
                        {body}
                      </div>
                    ) : (
                      <div key={idx}>{body}</div>
                    );
                  })}
                </div>
              </DictSourceBlock>
            );
          })}

          {moeEntry && (
            primaryGroups.length > 0 ? (
              <details className="group border-t border-paper-border/60 pt-3">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 text-xs text-ink-secondary hover:text-seal">
                  <span className="font-medium">
                    {t.moeRefTitle}
                    <span className="ml-2 font-normal text-ink-muted">
                      · {moeEntry.heteronyms.reduce((s, h) => s + (h.definitions?.length ?? 0), 0)}{" "}
                      {locale === "en" ? "senses" : locale === "zh-Hans" ? "义项" : "義項"}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-muted group-open:hidden">
                    {locale === "en" ? "Expand ▸" : locale === "zh-Hans" ? "展开 ▸" : "展開 ▸"}
                  </span>
                  <span className="hidden shrink-0 text-[11px] text-ink-muted group-open:inline">
                    {locale === "en" ? "Collapse ▾" : locale === "zh-Hans" ? "收起 ▾" : "收合 ▾"}
                  </span>
                </summary>
                <div className="mt-3">
                  <MoeVerbatimSection
                    entry={moeEntry}
                    navigate={props.navigate}
                    notation={props.notation}
                    nlFuzzy={props.nlFuzzy}
                    separated={false}
                    requestedHeadword={record.w}
                    onOpenCite={() => setCiteOpen(true)}
                    citationOpts={citationOpts}
                  />
                </div>
              </details>
            ) : (
              <MoeVerbatimSection
                entry={moeEntry}
                navigate={props.navigate}
                notation={props.notation}
                nlFuzzy={props.nlFuzzy}
                separated={false}
                requestedHeadword={record.w}
                onOpenCite={() => setCiteOpen(true)}
                citationOpts={citationOpts}
              />
            )
          )}

          {hakkaCertEntry && (
            primaryGroups.length > 0 || Boolean(moeEntry) ? (
              <details className="group border-t border-paper-border/60 pt-3">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 text-xs text-ink-secondary hover:text-seal">
                  <span className="font-medium">
                    {locale === "en"
                      ? "Hakka Cert Basic Vocab"
                      : locale === "zh-Hans"
                        ? "客语能力认证基本词汇"
                        : "客語能力認證基本詞彙"}
                    <span className="ml-2 font-normal text-ink-muted">
                      · {hakkaCertEntry.items.length}{" "}
                      {locale === "en" ? "rows" : locale === "zh-Hans" ? "条" : "筆"}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-muted group-open:hidden">
                    {locale === "en" ? "Expand ▸" : locale === "zh-Hans" ? "展开 ▸" : "展開 ▸"}
                  </span>
                  <span className="hidden shrink-0 text-[11px] text-ink-muted group-open:inline">
                    {locale === "en" ? "Collapse ▾" : locale === "zh-Hans" ? "收起 ▾" : "收合 ▾"}
                  </span>
                </summary>
                <div className="mt-3">
                  <HakkaCertVerbatimSection
                    entry={hakkaCertEntry}
                    navigate={props.navigate}
                    notation={props.notation}
                    nlFuzzy={props.nlFuzzy}
                    separated={false}
                    requestedHeadword={record.w}
                    onOpenCite={() => setCiteOpen(true)}
                    citationOpts={citationOpts}
                  />
                </div>
              </details>
            ) : (
              <HakkaCertVerbatimSection
                entry={hakkaCertEntry}
                navigate={props.navigate}
                notation={props.notation}
                nlFuzzy={props.nlFuzzy}
                separated={false}
                requestedHeadword={record.w}
                onOpenCite={() => setCiteOpen(true)}
                citationOpts={citationOpts}
              />
            )
          )}

          {histLexEntry && (
            <HistLexVerbatimSection
              entry={histLexEntry}
              navigate={props.navigate}
              notation={props.notation}
              nlFuzzy={props.nlFuzzy}
              separated={primaryGroups.length > 0 || Boolean(moeEntry) || Boolean(hakkaCertEntry)}
              collapseExtra={primaryGroups.length > 0 || Boolean(moeEntry) || Boolean(hakkaCertEntry)}
              requestedHeadword={record.w}
              onOpenCite={() => setCiteOpen(true)}
              citationOpts={citationOpts}
            />
          )}

          {isEnOnlyView && t.enOnlyNote && (
            <p className="text-xs text-ink-muted">
              <button
                type="button"
                onClick={openNewGloss}
                className="underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
              >
                {t.enOnlyNote}
              </button>
            </p>
          )}

          {record.md && record.md.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-paper-border/60 pt-3 text-xs text-ink-muted">
              <span>
                {locale === "en"
                  ? "Mandarin: "
                  : locale === "zh-Hans"
                    ? "普通话对应："
                    : "普通話對應："}
              </span>
              <SourceInfoButton
                sources={mdSources}
                context={l("普通話對應", "普通话对应", "Mandarin equivalent")}
                onOpen={setSourceInfo}
              />
              <span className="text-ink-secondary">
                {record.md.map((m, i) => (
                  <span key={m.value}>
                    {i > 0 && " · "}
                    {m.value}
                  </span>
                ))}
              </span>
            </div>
          )}

          {secondaryGlosses.length > 0 && (
            <div className="border-t border-paper-border/60 pt-3">
              <div className="flex items-baseline gap-2 text-xs text-ink-secondary">
                <button
                  type="button"
                  aria-expanded={showSecondary}
                  onClick={() => setShowSecondary((v) => !v)}
                  className="inline-flex flex-wrap items-baseline text-left transition-colors hover:text-seal"
                >
                  <span className="font-medium">
                    {l("更多辭書參考", "更多辞书参考", "More references")}
                  </span>
                  <span className="ml-2 font-normal text-ink-muted">
                    ·{" "}
                    {l(
                      `${secondaryGlosses.length} 條`,
                      `${secondaryGlosses.length} 条`,
                      `${secondaryGlosses.length} ${secondaryGlosses.length === 1 ? "entry" : "entries"}`,
                    )}
                  </span>
                </button>
                <SourceInfoButton
                  sources={secondaryGlossSources}
                  context={l("釋義", "释义", "Gloss")}
                  onOpen={setSourceInfo}
                />
                <button
                  type="button"
                  aria-expanded={showSecondary}
                  onClick={() => setShowSecondary((v) => !v)}
                  className="ml-auto flex-1 cursor-pointer text-right text-[11px] text-ink-muted transition-colors hover:text-seal"
                >
                  {showSecondary
                    ? l("收合 ▾", "收起 ▾", "Collapse ▾")
                    : l("展開 ▸", "展开 ▸", "Expand ▸")}
                </button>
              </div>

              {showSecondary && (
                <div className="mt-3 space-y-3 text-sm">
                  {secondaryGlosses.map((gl, idx) => {
                    const secAttr = resolveSourceAttribution(gl.src, locale, record.w);
                    return (
                    <div key={`sec-${gl.src}-${idx}`} className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className="font-medium text-ink-secondary">{secAttr.label}</span>
                        <span className="font-mono text-[11px]">{gl.license}</span>
                        <SourceInfoButton
                          sources={[gl.sourceId]}
                          context={l("釋義", "释义", "Gloss")}
                          onOpen={setSourceInfo}
                        />
                        {gl.via && (
                          <span>
                            {locale === "en"
                              ? "variant “"
                              : locale === "zh-Hans"
                                ? "异形词「"
                                : "異形詞「"}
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
                          <span className="rounded border border-paper-border px-1 py-0 text-[11px]">
                            {gl.pos}
                          </span>
                        )}
                        {gl.lang === "hak" && (
                          <span className="rounded border border-malachite/40 bg-malachite/10 px-1 py-0 text-[11px] text-malachite">
                            {locale === "en" ? "Hakka" : "客文"}
                          </span>
                        )}
                      </div>
                      {gl.zh && <p className="leading-relaxed text-ink-secondary">{gl.zh}</p>}
                      {gl.en && (
                        <p className="leading-relaxed text-ink-secondary/90">{gl.en}</p>
                      )}
                    </div>
                    );
                  })}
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
  );

  const dialectsSection =
    attestedDialects.length > 0 ? (
      <section id="dialects" className="scroll-mt-24">
        <h2 className="flex items-center gap-1.5 border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          <span>{t.dialectMatrixTitle}</span>
          <SourceInfoButton
            sources={dialectReadingSources}
            context={l("方言讀音", "方言读音", "Dialect reading")}
            onOpen={setSourceInfo}
          />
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
                    <td className="whitespace-nowrap py-3 pr-4">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={(e) => {
                          e.stopPropagation();
                          props.setActiveDialect(dm.slug);
                        }}
                        className="rounded text-left font-medium text-ink transition-colors hover:text-seal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                      >
                        {formatDialectName(dm, locale)}
                      </button>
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
                      {formatDialectNoteSources(list, locale)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    ) : null;

  return (
    <>
    <EntryLayout
      tocItems={tocItems}
      isBookmarked={props.isBookmarked}
      onToggleBookmark={props.onToggleBookmark}
      onSendToAnnotator={() => props.sendToAnnotator(record.ex?.[0]?.hak || record.w)}
      onOpenCite={() => setCiteOpen(true)}
      reportLabel={t.reportEntry}
      onReport={openCorrection}
      externalLinks={externalLinksContent}
      mobileFooter={
        <details className="rounded-lg border border-paper-border bg-paper px-4 py-3">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            {t.externalRefsTitle}
          </summary>
          <div className="mt-3">{externalLinksContent}</div>
        </details>
      }
    >
      <EntryMasthead
        headword={record.w}
        size="word"
        metaInline={
          <>
            {record.s && record.s !== record.w && (
              <span className="text-sm text-ink-muted">
                {locale === "en" ? "(Simp.: " : `（${locale === "zh-Hans" ? "简" : "簡"}：`}
                <span lang="zh-Hans">{record.s}</span>
                {locale === "en" ? ")" : "）"}
              </span>
            )}
            <SourceInfoButton
              sources={record.provenance.headword}
              context={l("詞頭", "词头", "Headword")}
              onOpen={setSourceInfo}
            />
          </>
        }
        activeDialectLabel={
          activeReadings.length > 0
            ? activeMeta
              ? formatDialectName(activeMeta, locale)
              : props.activeDialect
            : record.ps ||
              (locale === "en" ? "Reference" : locale === "zh-Hans" ? "参考音" : "參考音")
        }
        activeDialectLabelAccessory={
          <SourceInfoButton
            sources={mastheadReadingSources}
            context={l("參考音", "参考音", "Reference reading")}
            onOpen={setSourceInfo}
          />
        }
        readings={mastheadReadings}
        primaryHppSubtitle={primaryHpp}
        notation={props.notation}
        setNotation={props.setNotation}
        onCopyPron={() => copyText("pron", copyPronText)}
        copiedPron={copiedKey === "pron"}
        copyPronFailed={copyFailedKey === "pron"}
        dialectChips={attestedDialects.map((dm) => ({
          meta: dm,
          hpps: (record.d[dm.slug] ?? []).map((r) => r.p),
        }))}
        hideDialectStrip={dialectsFirst}
        activeDialect={props.activeDialect}
        onSelectDialect={props.setActiveDialect}
        nlFuzzy={props.nlFuzzy}
        locale={locale}
        isBookmarked={props.isBookmarked}
        onToggleBookmark={props.onToggleBookmark}
        onSendToAnnotator={() => props.sendToAnnotator(record.ex?.[0]?.hak || record.w)}
        onOpenCite={() => setCiteOpen(true)}
        reportLabel={t.reportEntry}
        onReport={openCorrection}
      />

      {dialectsFirst ? (
        <>
          {dialectsSection}
          {glossesSection}
        </>
      ) : (
        glossesSection
      )}

      {/* Corpus & Curated Examples */}
      {hasExamples && (
        <section id="examples" className="scroll-mt-24">
          <h2 className="flex items-center gap-1.5 border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            <span>{t.examplesTitle}</span>
            <SourceInfoButton
              sources={exampleSources}
              context={l("例句", "例句", "Example")}
              onOpen={setSourceInfo}
            />
          </h2>
          <div className="mt-5 space-y-5">
            {displayExamples.map((ex, i) => {
              const exText = locale === "zh-Hans" && ex.hakS ? ex.hakS : ex.hak;
              const exAttr = resolveSourceAttribution(ex.src, locale, record.w);
              return (
                <blockquote
                  key={i}
                  className="space-y-1 border-l-2 border-paper-borderStrong pl-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-serif text-[18px] leading-relaxed text-ink">{exText}</p>
                    <button
                      type="button"
                      onClick={() => props.sendToAnnotator(exText)}
                      className="mt-1 shrink-0 text-[11px] text-ink-muted transition-colors hover:text-seal"
                      title={t.openInAnnotator}
                    >
                      {t.navAnnotate} ↗
                    </button>
                  </div>
                  {ex.zh && <p className="text-sm text-ink-secondary">{ex.zh}</p>}
                  {ex.en && <p className="text-xs italic text-ink-muted">{ex.en}</p>}
                  <footer className="flex flex-wrap items-center gap-x-1.5 pt-0.5 text-[11px] text-ink-muted">
                    <span>{exAttr.label}</span>
                    {exAttr.license && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{exAttr.license}</span>
                      </>
                    )}
                  </footer>
                </blockquote>
              );
            })}
          </div>
        </section>
      )}

      {!dialectsFirst && dialectsSection}

      {/* Cross-dialect Synsets & Character Breakdown */}
      {hasRelated && (
        <section id="related" className="scroll-mt-24 space-y-6 border-t border-paper-border pt-6">
          {record.var && record.var.length > 0 && (
            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {t.variantsTitle}
              </h2>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {record.var.map((vr) => (
                  <AppLink
                    key={vr}
                    to={`/word/${encodeURIComponent(vr)}`}
                    onNavigate={props.navigate}
                    className="font-serif text-xl text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                  >
                    {vr}
                  </AppLink>
                ))}
              </div>
            </div>
          )}

          {record.syn && record.syn.length > 0 && (
            <div>
              <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                <span>{t.synsetTitle}</span>
                <SourceInfoButton
                  sources={synSources}
                  context={l("同義詞", "同义词", "Synonym")}
                  onOpen={setSourceInfo}
                />
              </h2>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {record.syn.map((sib) => (
                  <AppLink
                    key={sib.value}
                    to={`/word/${encodeURIComponent(sib.value)}`}
                    onNavigate={props.navigate}
                    className="font-serif text-xl text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                  >
                    {sib.value}
                  </AppLink>
                ))}
              </div>
            </div>
          )}

          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {t.charsBreakdown}
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {chars.map((ch, idx) => {
                const rawList = charReadings[ch] ?? [];
                const formatted =
                  rawList.length > 0
                    ? formatHppSequence(rawList[0], props.notation, props.activeDialect, {
                        nlFuzzy: props.nlFuzzy,
                        toneValues: activeMeta?.toneValues,
                      })
                    : "";
                return (
                  <AppLink
                    key={`${ch}-${idx}`}
                    to={`/char/${encodeURIComponent(ch)}?from=${encodeURIComponent(record.w)}`}
                    onNavigate={props.navigate}
                    className="group flex flex-col items-center rounded-lg border border-paper-border bg-paper px-4 py-2.5 transition-colors hover:border-seal/50"
                  >
                    <span className="font-serif text-2xl text-ink transition-colors group-hover:text-seal">
                      {ch}
                    </span>
                    {formatted && (
                      <span className="mt-0.5 font-ipa text-[11px] text-seal">{formatted}</span>
                    )}
                    <span className="mt-0.5 font-mono text-[11px] text-ink-muted">
                      U+{ch.codePointAt(0)?.toString(16).toUpperCase()}
                    </span>
                  </AppLink>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </EntryLayout>
    <CiteModal
      open={citeOpen}
      onClose={() => setCiteOpen(false)}
      citationOpts={citationOpts}
    />
    <SourceInfoModal
      selection={sourceInfo}
      onClose={() => setSourceInfo(null)}
      citationOpts={citationOpts}
      onOpenCite={() => {
        setSourceInfo(null);
        setCiteOpen(true);
      }}
    />
    </>
  );
}
