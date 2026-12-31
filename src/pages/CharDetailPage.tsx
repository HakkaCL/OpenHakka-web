import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, MapPin } from "lucide-react";
import type {
  CharRecord,
  CldfFormTuple,
  CldfVarietyMeta,
  GlossSource,
  HakkaCertEntry,
  HistLexEntry,
  Manifest,
  MoeEntry,
  NotationMode,
  Locale,
} from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { prefersReducedMotion, useAnnounce } from "../engine/a11y";
import { buildEntryBibtex } from "../engine/citation";
import { copyToClipboard } from "../engine/clipboard";
import { AppLink } from "../components/AppLink";
import { btnClass, inputClass, underlineTabClass } from "../components/ui/controls";
import { loadCldfCharForms, loadHakkaCertEntry, loadHistLexEntry, loadMoeEntry } from "../engine/dataLoader";
import {
  collapseTemporalVarieties,
  extractHppOnsetToIpaBucket,
  resolveGlossLayers,
} from "../engine/entryHelpers";
import { classifyFormBucket, type MapColorMode } from "../engine/mapGrouping";
import { searchClient } from "../engine/searchClient";
import {
  formatFormTone,
  formatCldfReading,
  formatHppSequence,
} from "../engine/phonology";
import { generateHakkaVariants } from "../engine/variants";
import { parseMcPosition, sortMcEntries } from "../engine/mcPosition";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { DictSourceBlock } from "../components/DictSourceBlock";
import { EntryLayout, EntryMasthead, type EntryTocItem } from "../components/EntryShell";
import { ExternalCharLinks } from "../components/ExternalCharLinks";
import { HakkaCertVerbatimSection } from "../components/HakkaCertVerbatimSection";
import { HistLexVerbatimSection } from "../components/HistLexVerbatimSection";
import { MoeVerbatimSection } from "../components/MoeVerbatimSection";

const DialectMicroMap = lazy(() =>
  import("../components/DialectMicroMap").then((m) => ({ default: m.DialectMicroMap })),
);

interface Props {
  char: string;
  manifest: Manifest;
  coreCharsReady: boolean;
  activeDialect: string;
  setActiveDialect: (slug: string) => void;
  notation: NotationMode;
  setNotation: (mode: NotationMode) => void;
  nlFuzzy: boolean;
  dark: boolean;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  navigate: (path: string) => void;
  sendToAnnotator: (text: string) => void;
  openContribute: (trigger: ContributionTrigger) => void;
}

type SubgroupFilter = "all" | "core" | "yuetai" | "tingzhou" | "taiwan" | "island" | "hist" | "she";

interface GroupedVariety {
  lidx: number;
  v: CldfVarietyMeta;
  readings: Array<{
    val: string;
    ipa: string;
    display: string;
    mc: string;
    toneClass: string;
    toneContour: string;
    source: string;
    license: string;
  }>;
  hasCoords: boolean;
}

type GroupedReading = GroupedVariety["readings"][number];

function ReadingLine({
  reading,
  variety,
  locale,
}: {
  reading: GroupedReading;
  variety: CldfVarietyMeta;
  locale: Locale;
}) {
  const tone = formatFormTone(
    reading.toneClass,
    reading.toneContour,
    variety.toneValues ?? {},
    locale,
  );
  const provenance = [reading.source, reading.license].filter(Boolean).join(" · ");
  return (
    <span
      title={provenance || undefined}
      className="inline-flex flex-wrap items-baseline gap-x-1.5"
    >
      <span className="whitespace-nowrap font-ipa text-[13px] font-medium text-seal">
        {reading.display}
      </span>
      {tone && (
        <span className="whitespace-nowrap text-[11px] text-ink-muted">{tone}</span>
      )}
    </span>
  );
}

const INITIAL_CLDF_COUNT = 20;
const LABIAL_INITIALS = new Set(["幫", "滂", "並", "明"]);

const VARIETY_NORM_MAP: Record<string, string> = {
  畬: "畲",
  臺: "台",
  廣: "广",
  閩: "闽",
  粵: "粤",
  話: "话",
  灣: "湾",
  東: "东",
  陸: "陆",
  島: "岛",
  歷: "历",
  史: "史",
  漢: "汉",
  縣: "县",
  陽: "阳",
  寧: "宁",
  華: "华",
  興: "兴",
  梅: "梅",
  長: "长",
  豐: "丰",
  順: "顺",
  連: "连",
  貴: "贵",
  溪: "溪",
  福: "福",
  寧國: "宁国",
  景: "景",
  雲: "云",
  鉛: "铅",
  潮: "潮",
  鳳: "凤",
  凰: "凰",
};

function normalizeFilterText(s: string): string {
  return Array.from(s.toLowerCase())
    .map((ch) => VARIETY_NORM_MAP[ch] ?? ch)
    .join("");
}

function matchesSubgroup(v: CldfVarietyMeta, filter: SubgroupFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "core":
      return v.tier === "standard" || v.tier === "core";
    case "yuetai":
      return v.subgroup.includes("粵臺");
    case "tingzhou":
      return v.subgroup.includes("汀州");
    case "taiwan":
      return v.tier === "taiwan";
    case "island":
      return v.subgroup.includes("方言島");
    case "hist":
      return v.isHist;
    case "she":
      return v.isShe;
  }
}

export function CharDetailPage(props: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [cldfForms, setCldfForms] = useState<CldfFormTuple[]>([]);
  const [moeEntry, setMoeEntry] = useState<MoeEntry | null>(null);
  const [hakkaCertEntry, setHakkaCertEntry] = useState<HakkaCertEntry | null>(null);
  const [histLexEntry, setHistLexEntry] = useState<HistLexEntry | null>(null);
  const [rec, setRec] = useState<CharRecord | null>(null);
  const [recLoaded, setRecLoaded] = useState(false);
  const [extrasLoaded, setExtrasLoaded] = useState(false);
  const [homophones, setHomophones] = useState<Record<string, string[]>>({});
  const [filterText, setFilterText] = useState("");
  const [subgroupFilter, setSubgroupFilter] = useState<SubgroupFilter>("all");
  const [showAllCldf, setShowAllCldf] = useState(false);
  const [showSecondary, setShowSecondary] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailedKey, setCopyFailedKey] = useState<string | null>(null);
  const [readingFilter, setReadingFilter] = useState<string | null>(null);
  const [mapColorMode, setMapColorMode] = useState<MapColorMode>("initial");
  const [mapActiveBucket, setMapActiveBucket] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ lidx: number; seq: number } | null>(null);
  const [highlightMc, setHighlightMc] = useState<string | null>(null);
  const mapSectionRef = useRef<HTMLElement>(null);

  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

  useEffect(() => {
    setHighlightMc(null);
  }, [props.char]);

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

  useEffect(() => {
    let alive = true;
    setRec(null);
    setRecLoaded(false);
    searchClient.getChar(props.char).then((record) => {
      if (!alive) return;
      setRec(record);
      if (props.coreCharsReady) setRecLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [props.char, props.coreCharsReady]);

  useEffect(() => {
    let alive = true;
    setExtrasLoaded(false);
    setShowAllCldf(false);
    setShowSecondary(false);
    setFilterText("");
    setSubgroupFilter("all");
    setFocusRequest(null);
    setReadingFilter(null);
    setMapActiveBucket(null);
    setMoeEntry(null);
    setHakkaCertEntry(null);
    setHistLexEntry(null);
    Promise.all([
      loadCldfCharForms(props.char)
        .then((forms) => {
          if (alive) setCldfForms(forms);
        })
        .catch(() => {
          if (alive) setCldfForms([]);
        }),
      loadMoeEntry(props.char)
        .then((moe) => {
          if (alive) setMoeEntry(moe);
        })
        .catch(() => {
          if (alive) setMoeEntry(null);
        }),
      loadHakkaCertEntry(props.char)
        .then((cert) => {
          if (alive) setHakkaCertEntry(cert);
        })
        .catch(() => {
          if (alive) setHakkaCertEntry(null);
        }),
      loadHistLexEntry(props.char)
        .then((hist) => {
          if (alive) setHistLexEntry(hist);
        })
        .catch(() => {
          if (alive) setHistLexEntry(null);
        }),
    ]).finally(() => {
      if (alive) setExtrasLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [props.char]);

  useEffect(() => {
    setReadingFilter(null);
    setMapActiveBucket(null);
  }, [props.activeDialect]);

  const activeDialectMeta = props.manifest.dialects.find((d) => d.slug === props.activeDialect);
  const activeReadings = rec?.r?.[props.activeDialect] ?? [];

  useEffect(() => {
    let alive = true;
    if (!props.coreCharsReady || activeReadings.length === 0) {
      setHomophones({});
      return;
    }
    searchClient
      .getHomophones(props.activeDialect, activeReadings, props.char, 28)
      .then((res) => {
        if (alive) setHomophones(res);
      })
      .catch(() => {
        if (alive) setHomophones({});
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.char, props.activeDialect, props.coreCharsReady, activeReadings.join("|")]);

  const handleSelectReading = (raw: string | null) => {
    const next = !raw || raw === readingFilter ? null : raw;
    setReadingFilter(next);
    if (!next) {
      setMapActiveBucket(null);
      return;
    }
    if (next === "__other") {
      setMapActiveBucket(null);
      return;
    }
    if (mapColorMode === "initial") {
      setMapActiveBucket(extractHppOnsetToIpaBucket(next));
    } else {
      setMapActiveBucket(null);
    }
  };

  const handleColorModeChange = (mode: MapColorMode) => {
    setMapColorMode(mode);
    setMapActiveBucket(null);
  };

  const cpHex = props.char.codePointAt(0)?.toString(16).toUpperCase() ?? "";
  const mcLabels =
    locale === "en"
      ? ["Initial", "Voicing", "Rime Grp", "Division", "Open/Round", "Tone"]
      : locale === "zh-Hans"
        ? ["声母", "清浊", "摄", "等", "开合", "声调"]
        : ["聲母", "清濁", "攝", "等", "開合", "聲調"];

  const mastheadReadings = activeReadings.map((r) => ({
    raw: r,
    display: formatHppSequence(r, props.notation, props.activeDialect, {
      nlFuzzy: props.nlFuzzy,
      toneValues: activeDialectMeta?.toneValues,
    }),
  }));
  const copyPronText = mastheadReadings.map((r) => r.display).join(" · ");
  const activeReadingFilter = readingFilter && readingFilter !== "__other" ? readingFilter : null;

  const tradForms = useMemo(() => {
    if (!rec) return [];
    if (rec.ts && rec.ts.length > 0) return rec.ts;
    return rec.t ? [rec.t] : [];
  }, [rec]);

  const hakkaVariants = useMemo(() => {
    const merged = new Set([
      ...(rec?.v ?? []),
      ...generateHakkaVariants(props.char, 6),
    ]);
    return [...merged]
      .filter((v) => v !== props.char && v !== rec?.s && !tradForms.includes(v))
      .slice(0, 6);
  }, [props.char, rec?.s, rec?.v, tradForms]);

  const attestedChips = useMemo(() => {
    const attested: typeof props.manifest.dialects = [];
    for (const dm of props.manifest.dialects) {
      const list = rec?.r?.[dm.slug] ?? [];
      if (list.length > 0) attested.push(dm);
    }
    return attested;
  }, [props.manifest.dialects, rec?.r]);

  const charGlosses: GlossSource[] = useMemo(() => {
    if (!rec || (!rec.zh && !rec.en)) return [];
    const isGradeA = rec.g === "A";
    return [
      {
        grade: isGradeA ? "A" : rec.g === "B" ? "B" : "C",
        src: isGradeA
          ? l("OpenHakka 詞義庫", "OpenHakka 词义库", "OpenHakka Glossary")
          : l("核心字表簡釋", "核心字表简释", "Core character gloss"),
        license: isGradeA ? "CC BY 4.0" : "CC BY-SA 4.0",
        zh: rec.zh,
        en: rec.en,
        pos: rec.pos,
        reg: rec.reg,
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec?.g, rec?.zh, rec?.en, rec?.pos, rec?.reg, locale]);

  const { primaryGlosses, secondaryGlosses, isEnOnlyView } =
    resolveGlossLayers({
      glosses: charGlosses,
      moeEntry,
      hakkaCertEntry,
      locale,
      preferVerbatimOverUnverified: true,
    });

  const compoundGroups = useMemo(() => {
    const cws = rec?.cw ?? [];
    if (cws.length === 0) return null;
    const rawCws = rec?.cws?.[props.activeDialect];
    if (!rawCws) return null;
    const syls = rawCws.split("|");
    if (syls.length !== cws.length) return null;

    const buckets = new Map<string, string[]>();
    const unmatched: string[] = [];
    const activeSet = new Set(activeReadings);
    for (let i = 0; i < cws.length; i += 1) {
      const syl = syls[i];
      if (!syl || (activeSet.size > 0 && !activeSet.has(syl))) {
        unmatched.push(cws[i]);
        continue;
      }
      const list = buckets.get(syl) ?? [];
      list.push(cws[i]);
      buckets.set(syl, list);
    }
    if (buckets.size < 2) return null;

    const ordered: Array<{ syl: string | null; words: string[] }> = [];
    const seen = new Set<string>();
    for (const r of activeReadings) {
      const words = buckets.get(r);
      if (words && words.length > 0) {
        ordered.push({ syl: r, words });
        seen.add(r);
      }
    }
    for (const [syl, words] of buckets.entries()) {
      if (!seen.has(syl)) ordered.push({ syl, words });
    }
    if (unmatched.length > 0) ordered.push({ syl: null, words: unmatched });
    return ordered;
  }, [rec?.cw, rec?.cws, props.activeDialect, activeReadings]);

  const groupedVarieties = useMemo(() => {
    const map = new Map<number, GroupedVariety>();
    const seenPair = new Map<number, Set<string>>();
    for (const [
      lidx,
      val,
      ipa,
      mc,
      toneClass,
      toneContour,
      source,
      license,
    ] of cldfForms) {
      const v = props.manifest.cldfVarieties[lidx];
      if (!v) continue;
      let pairSet = seenPair.get(lidx);
      if (!pairSet) {
        pairSet = new Set();
        seenPair.set(lidx, pairSet);
      }
      const key = `${val}\0${ipa}\0${mc}\0${toneClass}\0${toneContour}`;
      if (pairSet.has(key)) continue;
      pairSet.add(key);

      let entry = map.get(lidx);
      if (!entry) {
        entry = { lidx, v, readings: [], hasCoords: v.lat != null && v.lng != null };
        map.set(lidx, entry);
      }
      entry.readings.push({
        val,
        ipa,
        display: formatCldfReading(val, ipa, v, props.notation, props.nlFuzzy),
        mc,
        toneClass,
        toneContour,
        source,
        license,
      });
    }
    return [...map.values()];
  }, [cldfForms, props.manifest.cldfVarieties, props.notation, props.nlFuzzy]);

  const queryText = filterText.trim().toLowerCase();
  const normQuery = normalizeFilterText(queryText);
  const explicitYearSearch = /\b(18|19|20)\d{2}\b/.test(queryText);

  const displayVarieties = useMemo(() => {
    if (explicitYearSearch) {
      return groupedVarieties.map((g) => ({ ...g, foldedSnapshots: [] }));
    }
    return collapseTemporalVarieties(groupedVarieties);
  }, [groupedVarieties, explicitYearSearch]);
  const missingCoreDialects = useMemo(() => {
    const presentIds = new Set(groupedVarieties.map((group) => group.v.id));
    return props.manifest.dialects.filter((dialect) => !presentIds.has(dialect.cldfId));
  }, [groupedVarieties, props.manifest.dialects]);

  const subgroupCounts = useMemo(() => {
    const keys: SubgroupFilter[] = ["all", "core", "yuetai", "tingzhou", "taiwan", "island", "hist", "she"];
    const counts = new Map<SubgroupFilter, number>();
    for (const k of keys) {
      counts.set(k, displayVarieties.filter((g) => matchesSubgroup(g.v, k)).length);
    }
    return counts;
  }, [displayVarieties]);

  const subgroupPills = (
    [
      { key: "all", label: l("全部", "全部", "All") },
      { key: "core", label: l("核心精校", "核心精校", "Core") },
      { key: "yuetai", label: l("粵臺", "粤台", "Yuetai") },
      { key: "tingzhou", label: l("汀州", "汀州", "Tingzhou") },
      { key: "taiwan", label: l("臺灣", "台湾", "Taiwan") },
      { key: "island", label: l("方言島", "方言岛", "Islands") },
      { key: "hist", label: l("歷史文獻", "历史文献", "Hist.") },
      { key: "she", label: l("畬話", "畲话", "She") },
    ] satisfies Array<{ key: SubgroupFilter; label: string }>
  ).filter((pill) => pill.key === "all" || (subgroupCounts.get(pill.key) ?? 0) > 0);
  const activeScopeLabel =
    subgroupPills.find((pill) => pill.key === subgroupFilter)?.label ?? subgroupFilter;

  const filteredGroups = useMemo(() => {
    return displayVarieties.filter((g) => {
      if (!matchesSubgroup(g.v, subgroupFilter)) return false;
      if (highlightMc && !g.readings.some((r) => r.mc === highlightMc)) {
        return false;
      }
      if (mapActiveBucket) {
        const hitBucket = g.readings.some(
          (r) => classifyFormBucket(r.val, r.ipa, mapColorMode, locale) === mapActiveBucket,
        );
        if (!hitBucket) return false;
      }
      if (!normQuery) return true;
      return (
        normalizeFilterText(g.v.name).includes(normQuery) ||
        normalizeFilterText(g.v.loc).includes(normQuery) ||
        normalizeFilterText(g.v.subgroup).includes(normQuery) ||
        g.foldedSnapshots.some((s) => normalizeFilterText(s.name).includes(normQuery)) ||
        g.readings.some(
          (r) =>
            r.display.toLowerCase().includes(queryText) ||
            r.val.toLowerCase().includes(queryText) ||
            r.ipa.toLowerCase().includes(queryText) ||
            r.mc.toLowerCase().includes(queryText),
        )
      );
    });
  }, [
    displayVarieties,
    subgroupFilter,
    highlightMc,
    mapActiveBucket,
    mapColorMode,
    locale,
    queryText,
    normQuery,
  ]);

  const filteredReadingCount = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.readings.length, 0),
    [filteredGroups],
  );
  const filteredFoldedCount = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.foldedSnapshots.length, 0),
    [filteredGroups],
  );

  const hasActiveListFilter = Boolean(
    queryText || subgroupFilter !== "all" || mapActiveBucket || highlightMc,
  );
  const visibleGroups =
    hasActiveListFilter || showAllCldf
      ? filteredGroups
      : filteredGroups.slice(0, INITIAL_CLDF_COUNT);
  const hiddenCount = Math.max(0, filteredGroups.length - visibleGroups.length);

  const focusVarietyOnMap = (g: GroupedVariety) => {
    if (!g.hasCoords) return;
    setFocusRequest({ lidx: g.lidx, seq: Date.now() });
    mapSectionRef.current?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center",
    });
  };

  const openContributeReading = () =>
    props.openContribute({
      mode: "char-correction",
      headword: props.char,
      dialect: props.activeDialect,
      currentReading: rec?.r?.[props.activeDialect]?.[0] ?? rec?.r?.huiyang?.[0] ?? "",
    });

  const openContributeGloss = () =>
    props.openContribute({
      mode: "new-gloss",
      headword: props.char,
      dialect: props.activeDialect,
      currentReading: rec?.r?.[props.activeDialect]?.[0] ?? rec?.r?.huiyang?.[0] ?? "",
    });

  const bibtex = buildEntryBibtex({
    key: `openhakka_char_${cpHex}`,
    title: `${props.char} (U+${cpHex})`,
    path: `/char/${encodeURIComponent(props.char)}`,
    builtAt: props.manifest.builtAt,
  });

  const homophoneEntries = useMemo(
    () =>
      activeReadings
        .filter((r) => (homophones[r]?.length ?? 0) > 0)
        .map((r) => ({ reading: r, chars: homophones[r] })),
    [activeReadings, homophones],
  );

  const hasCompounds = Boolean(rec?.cw && rec.cw.length > 0);
  const hasHomophones = homophoneEntries.length > 0;
  const hasCldf = cldfForms.length > 0;
  const hasUnalignedReadings = cldfForms.some((form) => !form[3]);

  const tocItems: EntryTocItem[] = [];
  tocItems.push({ id: "glosses", label: t.glossTitle });
  if (hasCompounds) tocItems.push({ id: "compounds", label: t.compoundsTitle });
  if (hasHomophones) tocItems.push({ id: "homophones", label: t.homophonesTitle });
  if (hasCldf) {
    tocItems.push({
      id: "dialects",
      label: l("讀音與分佈", "读音与分布", "Readings & distribution"),
    });
  }

  const mcLegend = useMemo(() => {
    const entries: Array<{ position: string; fanqie: string }> = [];
    if (rec?.mc) {
      entries.push({ position: rec.mc, fanqie: rec.mcf ?? "" });
    }
    const known = new Set(entries.map((entry) => entry.position));
    (rec?.mce ?? []).forEach(([position, fanqie]) => {
      if (known.has(position)) return;
      known.add(position);
      entries.push({ position, fanqie });
    });
    for (const form of cldfForms) {
      const position = form[3];
      if (position && !known.has(position)) {
        known.add(position);
        entries.push({ position, fanqie: "" });
      }
    }
    return sortMcEntries(entries).map((entry, index) => ({
      ...entry,
      key: String.fromCharCode(65 + index),
    }));
  }, [rec, cldfForms]);
  const mcCount = mcLegend.length;
  const mcKeyByPosition = useMemo(
    () => new Map(mcLegend.map((entry) => [entry.position, entry.key])),
    [mcLegend],
  );
  const toggleHighlight = (position: string) => {
    setHighlightMc((current) => (current === position ? null : position));
  };
  const mcKeyClass = (active: boolean) =>
    `inline-flex h-4 min-w-4 items-center justify-center rounded px-1 font-mono text-[10px] leading-none transition-colors ${
      active ? "bg-seal text-seal-on" : "bg-paper-warm text-ink-muted"
    }`;

  const metaInline = (
    <>
      {rec?.s && rec.s !== props.char && (
        <span className="text-sm text-ink-muted">
          （{l("簡", "简", "Simp.")}：
          <button
            type="button"
            lang="zh-Hans"
            title={l("簡體寫法", "简体写法", "Simplified form")}
            onClick={() => props.navigate(`/char/${encodeURIComponent(rec.s!)}`)}
            className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
          >
            {rec.s}
          </button>
          ）
        </span>
      )}
      {tradForms.length > 0 && (
        <span className="text-sm text-ink-muted">
          （{l("繁", "繁", "Trad.")}：
          {tradForms.map((form, index) => (
            <span key={form}>
              {index > 0 && (locale === "en" ? ", " : "、")}
              <button
                type="button"
                lang="zh-Hant"
                title={l("繁體寫法", "繁体写法", "Traditional form")}
                onClick={() => props.navigate(`/char/${encodeURIComponent(form)}`)}
                className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
              >
                {form}
              </button>
            </span>
          ))}
          ）
        </span>
      )}
      {hakkaVariants.length > 0 && (
        <span className="text-xs text-ink-muted">
          {l("異體", "异体", "Var.")}：
          {hakkaVariants.map((v, i) => (
            <span key={v}>
              {i > 0 && " · "}
              <button
                type="button"
                onClick={() => props.navigate(`/char/${encodeURIComponent(v)}`)}
                className="font-serif text-sm text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
              >
                {v}
              </button>
            </span>
          ))}
        </span>
      )}
      <span className="font-mono text-xs text-ink-muted">U+{cpHex}</span>
      {mcCount > 0 && (
        <a
          href="#guangyun"
          title={l(
            mcCount > 1 ? `查看全部 ${mcCount} 個《廣韻》音` : "查看《廣韻》音韻地位",
            mcCount > 1 ? `查看全部 ${mcCount} 个《广韵》音` : "查看《广韵》音韵地位",
            mcCount > 1 ? `View all ${mcCount} Guangyun readings` : "View Guangyun position",
          )}
          className="inline-flex flex-wrap items-baseline gap-x-1.5 rounded-md font-serif text-sm underline-offset-4 transition-colors hover:bg-paper-warm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
        >
          <span className="font-medium text-seal">
            《{l("廣韻", "广韵", "Guangyun")}》
          </span>
          <span className="font-medium text-seal">
            {mcLegend[0]?.position}
          </span>
          {mcCount > 1 && (
            <span className="rounded bg-paper-warm px-1.5 py-0.5 font-mono text-[10px] font-normal text-ink-secondary">
              {l(`共 ${mcCount} 音`, `共 ${mcCount} 音`, `${mcCount} readings`)}
            </span>
          )}
        </a>
      )}
    </>
  );

  const primaryGroups: Array<{
    src: string;
    license: string;
    items: typeof primaryGlosses;
  }> = [];
  for (const gl of primaryGlosses) {
    const existing = primaryGroups.find(
      (g) => g.src === gl.src && g.license === gl.license,
    );
    if (existing) {
      existing.items.push(gl);
    } else {
      primaryGroups.push({ src: gl.src, license: gl.license, items: [gl] });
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
            const meta = <span className="font-mono">{group.license}</span>;

            return (
              <DictSourceBlock
                key={`${group.src}-${group.license}-${gIdx}`}
                title={group.src}
                meta={meta}
                separated={gIdx > 0}
              >
                <div className="space-y-3.5">
                  {group.items.map((gl, idx) => {
                    const body = (
                      <div className="space-y-2">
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
                                <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-ink-secondary">
                                  {gl.pos}
                                </span>
                              )}
                              {gl.reg && (
                                <span className="mr-2 inline-block rounded border border-paper-border px-1.5 py-0.5 align-middle text-[10px] leading-none text-ink-muted">
                                  {gl.reg}
                                </span>
                              )}
                              {locale !== "en" && (
                                <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle font-mono text-[10px] font-medium leading-none text-ink-secondary">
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
                        {gl.grade === "A" && rec?.ex && (
                          <blockquote className="space-y-0.5 border-l-2 border-paper-borderStrong pl-4">
                            <div className="flex items-start justify-between gap-3">
                              <p className="font-serif text-[17px] leading-relaxed text-ink">
                                {rec.ex.hak}
                              </p>
                              <button
                                type="button"
                                onClick={() => props.sendToAnnotator(rec.ex!.hak)}
                                className="mt-1 shrink-0 text-[11px] text-ink-muted transition-colors hover:text-seal"
                                title={t.openInAnnotator}
                              >
                                {t.navAnnotate} ↗
                              </button>
                            </div>
                            {rec.ex.zh && <p className="text-sm text-ink-secondary">{rec.ex.zh}</p>}
                            {rec.ex.en && <p className="text-xs italic text-ink-muted">{rec.ex.en}</p>}
                          </blockquote>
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
                      {l("義項", "义项", "senses")}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-muted group-open:hidden">
                    {l("展開 ▸", "展开 ▸", "Expand ▸")}
                  </span>
                  <span className="hidden shrink-0 text-[11px] text-ink-muted group-open:inline">
                    {l("收合 ▾", "收起 ▾", "Collapse ▾")}
                  </span>
                </summary>
                <div className="mt-3">
                  <MoeVerbatimSection
                    entry={moeEntry}
                    navigate={props.navigate}
                    notation={props.notation}
                    nlFuzzy={props.nlFuzzy}
                    separated={false}
                    requestedHeadword={props.char}
                    activeReadingFilter={activeReadingFilter}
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
                requestedHeadword={props.char}
                activeReadingFilter={activeReadingFilter}
              />
            )
          )}

          {hakkaCertEntry && (
            primaryGroups.length > 0 || Boolean(moeEntry) ? (
              <details className="group border-t border-paper-border/60 pt-3">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 text-xs text-ink-secondary hover:text-seal">
                  <span className="font-medium">
                    {l("客語能力認證基本詞彙", "客语能力认证基本词汇", "Hakka Cert Basic Vocab")}
                    <span className="ml-2 font-normal text-ink-muted">
                      · {hakkaCertEntry.items.length} {l("組", "组", "groups")}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-muted group-open:hidden">
                    {l("展開 ▸", "展开 ▸", "Expand ▸")}
                  </span>
                  <span className="hidden shrink-0 text-[11px] text-ink-muted group-open:inline">
                    {l("收合 ▾", "收起 ▾", "Collapse ▾")}
                  </span>
                </summary>
                <div className="mt-3">
                  <HakkaCertVerbatimSection
                    entry={hakkaCertEntry}
                    navigate={props.navigate}
                    notation={props.notation}
                    nlFuzzy={props.nlFuzzy}
                    separated={false}
                    requestedHeadword={props.char}
                    activeReadingFilter={activeReadingFilter}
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
                requestedHeadword={props.char}
                activeReadingFilter={activeReadingFilter}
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
              requestedHeadword={props.char}
            />
          )}

          {isEnOnlyView && t.enOnlyNote && (
            <p className="text-xs text-ink-muted">
              <button
                type="button"
                onClick={openContributeGloss}
                className="underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
              >
                {t.enOnlyNote}
              </button>
            </p>
          )}

          {secondaryGlosses.length > 0 && (
            <div className="border-t border-paper-border/60 pt-3">
              <button
                type="button"
                onClick={() => setShowSecondary((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-seal"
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
                        <span className="font-mono text-[11px]">{gl.license}</span>
                      </div>
                      {gl.zh && <p className="leading-relaxed text-ink-secondary">{gl.zh}</p>}
                      {gl.en && <p className="leading-relaxed text-ink-secondary/90">{gl.en}</p>}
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
            onClick={openContributeGloss}
            className="text-xs text-seal underline decoration-paper-borderStrong underline-offset-4 hover:decoration-seal"
          >
            {t.reviewSubmit}
          </button>
        </p>
      )}
    </section>
  );

  const compoundsSection = hasCompounds ? (
    <section id="compounds" className="scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-paper-border pb-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          {t.compoundsTitle}
        </h2>
        {compoundGroups && activeDialectMeta && (
          <span className="text-[11px] text-ink-muted">
            {l(
              `按${formatDialectName(activeDialectMeta, locale)}讀音分組`,
              `按${formatDialectName(activeDialectMeta, locale)}读音分组`,
              `Grouped by ${formatDialectName(activeDialectMeta, locale)} reading`,
            )}
          </span>
        )}
      </div>

      {compoundGroups ? (
        <div className="mt-4 space-y-4">
          {/* Zero-Box underline reading cross-filter synced with Masthead & MicroMap */}
          <div className="flex items-stretch gap-5 overflow-x-auto border-b border-paper-border">
            <button
              type="button"
              aria-pressed={!readingFilter}
              onClick={() => handleSelectReading(null)}
              className={underlineTabClass(!readingFilter, "md")}
            >
              <span>{l("全部", "全部", "All")}</span>
              <span className="font-mono text-[11px] text-ink-muted">{rec!.cw!.length}</span>
            </button>
            {compoundGroups.map((grp) => {
              const key = grp.syl ?? "__other";
              const active = readingFilter === key;
              const label = grp.syl
                ? formatHppSequence(grp.syl, props.notation, props.activeDialect, {
                    nlFuzzy: props.nlFuzzy,
                    toneValues: activeDialectMeta?.toneValues,
                  })
                : l("其他", "其他", "Other");
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectReading(key)}
                  className={underlineTabClass(active, "md")}
                >
                  <span className={grp.syl ? "font-ipa" : ""}>{label}</span>
                  <span className="font-mono text-[11px] text-ink-muted">{grp.words.length}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {compoundGroups
              .filter((grp) => !readingFilter || (grp.syl ?? "__other") === readingFilter)
              .map((grp) => (
                <div
                  key={grp.syl ?? "__other"}
                  className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-4"
                >
                  <span className="inline-flex h-6 w-fit shrink-0 items-center rounded border border-paper-border bg-paper px-2 font-ipa text-xs font-medium leading-none text-seal">
                    {grp.syl
                      ? formatHppSequence(grp.syl, props.notation, props.activeDialect, {
                          nlFuzzy: props.nlFuzzy,
                          toneValues: activeDialectMeta?.toneValues,
                        })
                      : l("其他", "其他", "Other")}
                  </span>
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                    {grp.words.map((cw) => (
                      <AppLink
                        key={cw}
                        to={`/word/${encodeURIComponent(cw)}`}
                        onNavigate={props.navigate}
                        className="font-serif text-lg text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                      >
                        {cw}
                      </AppLink>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          {rec!.cw!.map((cw) => (
            <AppLink
              key={cw}
              to={`/word/${encodeURIComponent(cw)}`}
              onNavigate={props.navigate}
              className="font-serif text-lg text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
            >
              {cw}
            </AppLink>
          ))}
        </div>
      )}
    </section>
  ) : null;

  const guangyunLegend =
    mcCount > 0 ? (
      <div id="guangyun" className="scroll-mt-24 border-b border-paper-border/70 pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-serif text-sm font-semibold text-seal">
            《{l("廣韻", "广韵", "Guangyun")}》
            {l("音韻地位", "音韵地位", "positions")}
            <span className="ml-1.5 font-mono text-[11px] font-normal text-ink-muted">
              {mcCount}
            </span>
          </h3>
          <span className="text-[11px] text-ink-muted">
            {l(
              "點擊可篩選讀音及地圖",
              "点击可筛选读音及地图",
              "Select to filter readings and the map",
            )}
          </span>
        </div>
        <ul className="mt-2 space-y-1 border-t border-paper-border/60 pt-2">
          {mcLegend.map((entry) => {
            const parts = parseMcPosition(entry.position);
            return (
              <li key={entry.position}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
                  <button
                    type="button"
                    aria-pressed={highlightMc === entry.position}
                    title={l(
                      "套用此音韻地位篩選讀音",
                      "应用此音韵地位筛选读音",
                      "Filter readings by this position",
                    )}
                    onClick={() => toggleHighlight(entry.position)}
                    className="inline-flex flex-wrap items-baseline gap-x-2 rounded-md px-0.5 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                  >
                    <span className={mcKeyClass(highlightMc === entry.position)}>
                      {entry.key}
                    </span>
                    <span className="font-serif text-[13px] text-ink">
                      {entry.position}
                    </span>
                    {entry.fanqie && (
                      <span className="text-ink-muted">
                        {l("反切", "反切", "Fanqie")}{" "}
                        <span className="font-serif">{entry.fanqie}</span>
                      </span>
                    )}
                  </button>
                  {parts && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:justify-end">
                      {parts.map((val, i) => {
                        const isLabialKaiheNa =
                          i === 4 && !val && LABIAL_INITIALS.has(parts[0]);
                        return (
                          <span
                            key={mcLabels[i]}
                            title={
                              isLabialKaiheNa
                                ? l(
                                    "唇音傳統不計開合",
                                    "唇音传统不计开合",
                                    "Labials traditionally unmarked for rounding",
                                  )
                                : undefined
                            }
                          >
                            <span className="text-ink-muted">
                              {mcLabels[i]}
                            </span>{" "}
                            <span
                              className={`font-serif ${
                                isLabialKaiheNa
                                  ? "text-ink-muted"
                                  : "font-medium text-ink"
                              }`}
                            >
                              {isLabialKaiheNa
                                ? l("不計", "不计", "n/a")
                                : val || "—"}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;

  if (
    recLoaded &&
    extrasLoaded &&
    !rec &&
    cldfForms.length === 0 &&
    !moeEntry &&
    !hakkaCertEntry &&
    !histLexEntry
  ) {
    return (
      <EntryLayout
        tocItems={[]}
        isBookmarked={props.isBookmarked}
        onToggleBookmark={props.onToggleBookmark}
        onSendToAnnotator={() => props.sendToAnnotator(props.char)}
        imeHref="https://ime.hakkacl.org"
        onCopyBibtex={() => copyText("bib", bibtex)}
        copiedBibtex={copiedKey === "bib"}
        copyBibtexFailed={copyFailedKey === "bib"}
        reportLabel={l("貢獻讀音", "贡献读音", "Contribute reading")}
        onReport={openContributeReading}
        externalLinks={<ExternalCharLinks char={props.char} cpHex={cpHex} />}
        mobileFooter={<ExternalCharLinks char={props.char} cpHex={cpHex} compactMobile />}
      >
        <div className="space-y-4 py-6">
          <h1 className="font-serif text-[52px] font-semibold leading-none text-ink">{props.char}</h1>
          <p className="text-sm text-ink-secondary">{t.noResults}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <AppLink
              to="/"
              onNavigate={props.navigate}
              className={btnClass("secondary", "lg")}
            >
              {t.backToDict}
            </AppLink>
            <button
              type="button"
              onClick={openContributeReading}
              className={btnClass("primary", "lg")}
            >
              {l("補充這個單字", "补充这个单字", "Contribute this character")}
            </button>
          </div>
        </div>
      </EntryLayout>
    );
  }

  return (
    <EntryLayout
      tocItems={tocItems}
      isBookmarked={props.isBookmarked}
      onToggleBookmark={props.onToggleBookmark}
      onSendToAnnotator={() => props.sendToAnnotator(rec?.ex?.hak || props.char)}
      imeHref="https://ime.hakkacl.org"
      onCopyBibtex={() => copyText("bib", bibtex)}
      copiedBibtex={copiedKey === "bib"}
      copyBibtexFailed={copyFailedKey === "bib"}
      reportLabel={l("糾音/補音", "纠音/补音", "Suggest reading")}
      onReport={openContributeReading}
      externalLinks={<ExternalCharLinks char={props.char} cpHex={cpHex} />}
      mobileFooter={<ExternalCharLinks char={props.char} cpHex={cpHex} compactMobile />}
    >
      <EntryMasthead
        headword={props.char}
        size="char"
        metaInline={metaInline}
        activeDialectLabel={
          activeDialectMeta ? formatDialectName(activeDialectMeta, locale) : props.activeDialect
        }
        readings={mastheadReadings}
        interactiveReadings={activeReadings.length > 1}
        selectedReading={activeReadingFilter}
        onSelectReading={handleSelectReading}
        primaryHppSubtitle={activeReadings.join(" · ")}
        notation={props.notation}
        setNotation={props.setNotation}
        onCopyPron={() => copyText("pron", copyPronText)}
        copiedPron={copiedKey === "pron"}
        copyPronFailed={copyFailedKey === "pron"}
        dialectChips={attestedChips.map((dm) => ({
          meta: dm,
          hpps: rec?.r?.[dm.slug] ?? [],
        }))}
        activeDialect={props.activeDialect}
        onSelectDialect={props.setActiveDialect}
        nlFuzzy={props.nlFuzzy}
        locale={locale}
        isBookmarked={props.isBookmarked}
        onToggleBookmark={props.onToggleBookmark}
        onSendToAnnotator={() => props.sendToAnnotator(rec?.ex?.hak || props.char)}
        imeHref="https://ime.hakkacl.org"
        onCopyBibtex={() => copyText("bib", bibtex)}
        copiedBibtex={copiedKey === "bib"}
        copyBibtexFailed={copyFailedKey === "bib"}
        reportLabel={l("糾音/補音", "纠音/补音", "Suggest reading")}
        onReport={openContributeReading}
      />

      {glossesSection}
      {compoundsSection}

      {/* Zero-cost Homophones section */}
      {hasHomophones && (
        <section id="homophones" className="scroll-mt-24 space-y-3 border-t border-paper-border pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {t.homophonesTitle}
            </h2>
            {activeDialectMeta && (
              <span className="text-[11px] text-ink-muted">
                {formatDialectName(activeDialectMeta, locale)}
              </span>
            )}
          </div>
          <div className="space-y-3">
            {homophoneEntries.map(({ reading, chars }) => (
              <div
                key={reading}
                className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-4"
              >
                <span className="inline-flex h-6 w-fit shrink-0 items-center rounded border border-paper-border bg-paper px-2 font-ipa text-xs font-medium leading-none text-seal">
                  {formatHppSequence(reading, props.notation, props.activeDialect, {
                    nlFuzzy: props.nlFuzzy,
                    toneValues: activeDialectMeta?.toneValues,
                  })}
                </span>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {chars.map((hch) => (
                    <button
                      key={hch}
                      type="button"
                      onClick={() => props.navigate(`/char/${encodeURIComponent(hch)}`)}
                      className="font-serif text-lg text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                    >
                      {hch}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* One readings-and-distribution section: one map and one readings table. */}
      {hasCldf && (
        <section
          id="dialects"
          ref={mapSectionRef}
          className="scroll-mt-24 space-y-4 border-t border-paper-border pt-6"
        >
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {l("讀音與分佈", "读音与分布", "Readings & distribution")}
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              {l(
                "核心精校 11 腔 · CLDF 231 比較點",
                "核心精校 11 腔 · CLDF 231 比较点",
                "11 curated core varieties · 231 CLDF comparison points",
              )}
            </p>
          </div>

          {guangyunLegend}

          <Suspense
            fallback={
              <div className="flex h-[380px] items-center justify-center rounded-lg border border-paper-border bg-paper text-xs text-ink-muted sm:h-[440px]">
                {t.loadingMap}
              </div>
            }
          >
            <DialectMicroMap
              varieties={props.manifest.cldfVarieties}
              forms={cldfForms}
              dark={props.dark}
              notation={props.notation}
              setNotation={props.setNotation}
              nlFuzzy={props.nlFuzzy}
              colorMode={mapColorMode}
              onColorModeChange={handleColorModeChange}
              activeBucket={mapActiveBucket}
              onActiveBucketChange={setMapActiveBucket}
              focusRequest={focusRequest}
              mcFilter={highlightMc}
              mcKeys={mcKeyByPosition}
              onSelectVariety={(name) => {
                setSubgroupFilter("all");
                setFilterText(name);
              }}
            />
          </Suspense>

          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {l(
                  `讀音總表 · ${activeScopeLabel} ${filteredGroups.length} 點有讀音 · ${filteredReadingCount} 條讀音${filteredFoldedCount > 0 ? `（另含 ${filteredFoldedCount} 個折疊歷史年份）` : ""}`,
                  `读音总表 · ${activeScopeLabel} ${filteredGroups.length} 点有读音 · ${filteredReadingCount} 条读音${filteredFoldedCount > 0 ? `（另含 ${filteredFoldedCount} 个折叠历史年份）` : ""}`,
                  `Readings · ${activeScopeLabel} ${filteredGroups.length} points with readings · ${filteredReadingCount} readings${filteredFoldedCount > 0 ? ` (${filteredFoldedCount} folded historical)` : ""}`,
                )}
              </h3>
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={t.filterVarietiesPlaceholder}
                aria-label={t.filterVarietiesPlaceholder}
                className={`${inputClass("md")} w-full max-w-xs`}
              />
            </div>

            {subgroupPills.length > 1 && (
              <div className="flex items-stretch gap-5 overflow-x-auto border-b border-paper-border">
                {subgroupPills.map((pill) => {
                  const active = subgroupFilter === pill.key;
                  const count = subgroupCounts.get(pill.key) ?? 0;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSubgroupFilter(pill.key)}
                      className={underlineTabClass(active, "md")}
                    >
                      <span>{pill.label}</span>
                      <span className="font-mono text-[11px] text-ink-muted">{count}</span>
                    </button>
                  );
                })}
                {mapActiveBucket && (
                  <button
                    type="button"
                    onClick={() => setMapActiveBucket(null)}
                    className="inline-flex h-6 shrink-0 self-center items-center gap-1 rounded bg-seal-soft px-2 text-[11px] font-medium leading-none text-seal transition-opacity hover:opacity-80"
                  >
                    <span className="font-ipa">{mapActiveBucket}</span> ×
                  </button>
                )}
                {highlightMc && (
                  <button
                    type="button"
                    onClick={() => setHighlightMc(null)}
                    className="inline-flex h-6 shrink-0 self-center items-center gap-1 rounded bg-seal-soft px-2 text-[11px] font-medium leading-none text-seal transition-opacity hover:opacity-80"
                  >
                    <span className="font-mono">
                      {mcKeyByPosition.get(highlightMc) ?? ""}
                    </span>
                    <span className="font-serif">{highlightMc}</span> ×
                  </button>
                )}
              </div>
            )}

            {/* On phones the same row data becomes compact, wrapped cards. */}
            {visibleGroups.length > 0 && (
              <div className="space-y-2 sm:hidden">
                {visibleGroups.map((g) => {
                  const foldedYears = g.foldedSnapshots
                    .map((snapshot) => (snapshot.year ? String(snapshot.year) : snapshot.name))
                    .join(" · ");
                  const unaligned = g.readings.filter((r) => !r.mc);
                  return (
                    <article
                      key={g.lidx}
                      className={`rounded-lg border border-paper-border bg-paper p-3 text-xs ${
                        focusRequest?.lidx === g.lidx ? "border-seal/50 bg-seal-soft/30" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => focusVarietyOnMap(g)}
                          disabled={!g.hasCoords}
                          className="inline-flex min-w-0 items-start gap-1 rounded text-left font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                        >
                          {g.hasCoords && (
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-ink-muted" />
                          )}
                          <span>{g.v.name}</span>
                        </button>
                        <div className="flex flex-wrap justify-end gap-1">
                          {g.v.isHist && (
                            <span className="rounded bg-ochre-soft px-1.5 py-0.5 text-[10px] font-medium leading-none text-ochre">
                              {l("歷史", "历史", "Hist.")}
                            </span>
                          )}
                          {g.v.isShe && (
                            <span className="rounded bg-malachite-soft px-1.5 py-0.5 text-[10px] font-medium leading-none text-malachite">
                              {l("畬", "畲", "She")}
                            </span>
                          )}
                          {(g.v.tier === "standard" || g.v.tier === "core") && (
                            <span className="rounded bg-seal-soft px-1.5 py-0.5 text-[10px] font-medium leading-none text-seal">
                              {l("精校", "精校", "Curated")}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 text-[11px] text-ink-muted">
                        {g.v.loc || g.v.subgroup}
                      </div>
                      {foldedYears && (
                        <div className="mt-0.5 text-[11px] text-ink-muted">
                          {l(`另見 ${foldedYears}`, `另见 ${foldedYears}`, `Also ${foldedYears}`)}
                        </div>
                      )}
                      <div className="mt-2.5 space-y-1.5">
                        {mcLegend.map((entry) => {
                          const readings = g.readings.filter((r) => r.mc === entry.position);
                          if (readings.length === 0) return null;
                          return (
                            <div
                              key={entry.position}
                              className={`flex items-baseline gap-1.5 rounded ${
                                highlightMc === entry.position ? "bg-seal-soft/50" : ""
                              }`}
                            >
                              <span className={mcKeyClass(highlightMc === entry.position)}>
                                {entry.key}
                              </span>
                              <span className="w-[4.7rem] shrink-0 font-serif text-[11px] text-ink-muted">
                                {entry.position}
                              </span>
                              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                                {readings.map((r, idx) => (
                                  <ReadingLine
                                    key={`${r.val}-${r.ipa}-${r.mc}-${idx}`}
                                    reading={r}
                                    variety={g.v}
                                    locale={locale}
                                  />
                                ))}
                              </span>
                            </div>
                          );
                        })}
                        {unaligned.length > 0 && (
                          <div className="flex items-baseline gap-1.5">
                            <span className="w-[4.7rem] shrink-0 text-[11px] text-ink-muted">
                              {l("未對齊", "未对齐", "Unaligned")}
                            </span>
                            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                              {unaligned.map((r, idx) => (
                                <ReadingLine
                                  key={`${r.val}-${r.ipa}-unaligned-${idx}`}
                                  reading={r}
                                  variety={g.v}
                                  locale={locale}
                                />
                              ))}
                            </span>
                          </div>
                        )}
                      </div>
                      {g.v.year && (
                        <div className="mt-2 text-right font-mono text-[10px] text-ink-muted">
                          {g.v.year}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* Flat hairline CLDF table (temporal snapshots folded cleanly) */}
            <div
              className={`${
                visibleGroups.length > 0 ? "hidden sm:block" : ""
              } overflow-x-auto`}
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-paper-border text-[11px] text-ink-muted">
                    <th className="py-2.5 pr-4 font-medium">
                      {l("方言點", "方言点", "Variety")}
                    </th>
                    <th className="hidden sm:table-cell py-2.5 pr-4 font-medium">
                      {l("地區 / 支系", "地区 / 支系", "Region / Subgroup")}
                    </th>
                    {mcLegend.map((entry) => (
                      <th
                        key={entry.position}
                        className={`py-2.5 pl-3 pr-3 align-bottom font-medium ${
                          highlightMc === entry.position ? "bg-seal-soft/40" : ""
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={highlightMc === entry.position}
                          title={l(
                            `以 ${entry.position} 篩選`,
                            `以 ${entry.position} 筛选`,
                            `Filter by ${entry.position}`,
                          )}
                          onClick={() => toggleHighlight(entry.position)}
                          className="inline-flex flex-col items-start gap-0.5 rounded text-left hover:text-seal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                        >
                          <span className="inline-flex items-baseline gap-1">
                            <span className={mcKeyClass(highlightMc === entry.position)}>
                              {entry.key}
                            </span>
                            <span className="whitespace-nowrap font-serif text-[12px] text-ink">
                              {entry.position}
                            </span>
                          </span>
                          {entry.fanqie && (
                            <span className="font-serif text-[10px] font-normal text-ink-muted">
                              {entry.fanqie}
                            </span>
                          )}
                        </button>
                      </th>
                    ))}
                    {hasUnalignedReadings && (
                      <th className="py-2.5 pl-3 pr-3 align-bottom font-medium">
                        {l("未對齊", "未对齐", "Unaligned")}
                      </th>
                    )}
                    <th className="hidden py-2.5 pl-3 font-medium lg:table-cell">
                      {l("年份", "年份", "Year")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-border/60">
                  {visibleGroups.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3 + mcLegend.length + (hasUnalignedReadings ? 1 : 0)}
                        className="py-8 text-center text-xs text-ink-muted"
                      >
                        <div className="space-y-2.5">
                          <p>
                            {l(
                              "目前篩選條件下沒有符合的方言點。",
                              "当前筛选条件下没有符合的方言点。",
                              "No varieties match the current filters.",
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setFilterText("");
                              setSubgroupFilter("all");
                              setMapActiveBucket(null);
                              setHighlightMc(null);
                            }}
                            className={btnClass("secondary", "md")}
                          >
                            {l("重置篩選", "重置筛选", "Reset filters")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    visibleGroups.map((g) => {
                    const isFocused = focusRequest?.lidx === g.lidx;
                    const foldedYears = g.foldedSnapshots
                      .map((s) => (s.year ? String(s.year) : s.name))
                      .join(" · ");
                    return (
                      <tr
                        key={g.lidx}
                        onClick={() => focusVarietyOnMap(g)}
                        className={`${g.hasCoords ? "cursor-pointer" : ""} transition-colors ${
                          isFocused ? "bg-seal-soft/45" : "hover:bg-paper"
                        }`}
                        title={
                          g.hasCoords
                            ? l(
                                "點擊在地圖上定位",
                                "点击在地图上定位",
                                "Click to locate on map",
                              )
                            : undefined
                        }
                      >
                        <td className="whitespace-nowrap py-2.5 pr-4 font-medium text-ink">
                          {g.hasCoords ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                focusVarietyOnMap(g);
                              }}
                              aria-label={l(
                                `在地圖上定位 ${g.v.name}`,
                                `在地图上定位 ${g.v.name}`,
                                `Locate ${g.v.name} on map`,
                              )}
                              className="inline-flex items-center gap-1 rounded text-left hover:text-seal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                            >
                              <MapPin className="h-3 w-3 shrink-0 text-ink-muted" />
                              <span>{g.v.name}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <span>{g.v.name}</span>
                            </span>
                          )}
                          {g.v.isHist && (
                            <span className="ml-1.5 inline-block rounded bg-ochre-soft px-1.5 py-0.5 align-baseline text-[11px] font-medium leading-none text-ochre">
                              {l("歷史", "历史", "Hist.")}
                            </span>
                          )}
                          {g.v.isShe && (
                            <span className="ml-1.5 inline-block rounded bg-malachite-soft px-1.5 py-0.5 align-baseline text-[11px] font-medium leading-none text-malachite">
                              {l("畬", "畲", "She")}
                            </span>
                          )}
                          {(g.v.tier === "standard" || g.v.tier === "core") && (
                            <span className="ml-1.5 inline-block rounded bg-seal-soft px-1.5 py-0.5 align-baseline text-[11px] font-medium leading-none text-seal">
                              {l("精校", "精校", "Curated")}
                            </span>
                          )}
                          {foldedYears && (
                            <div className="mt-0.5 pl-4 text-[11px] font-normal text-ink-muted">
                              {l(`另見 ${foldedYears}`, `另见 ${foldedYears}`, `Also ${foldedYears}`)}
                            </div>
                          )}
                          <div className="sm:hidden mt-0.5 pl-4 text-[11px] font-normal text-ink-muted whitespace-normal">
                            {g.v.loc || g.v.subgroup}
                          </div>
                        </td>
                        <td className="hidden sm:table-cell py-2.5 pr-4 text-ink-muted">
                          {g.v.loc || g.v.subgroup}
                        </td>
                        {mcLegend.map((entry) => {
                          const readings = g.readings.filter((r) => r.mc === entry.position);
                          return (
                            <td
                              key={entry.position}
                              className={`py-2.5 px-3 align-top ${
                                highlightMc === entry.position ? "bg-seal-soft/30" : ""
                              }`}
                            >
                              {readings.length > 0 ? (
                                <div className="space-y-1">
                                  {readings.map((r, idx) => (
                                    <ReadingLine
                                      key={`${r.val}-${r.ipa}-${r.mc}-${idx}`}
                                      reading={r}
                                      variety={g.v}
                                      locale={locale}
                                    />
                                  ))}
                                </div>
                              ) : (
                                <span className="text-ink-muted">—</span>
                              )}
                            </td>
                          );
                        })}
                        {hasUnalignedReadings && (
                          <td className="py-2.5 px-3 align-top">
                            {g.readings.some((r) => !r.mc) ? (
                              <div className="space-y-1">
                                {g.readings
                                  .filter((r) => !r.mc)
                                  .map((r, idx) => (
                                    <ReadingLine
                                      key={`${r.val}-${r.ipa}-unaligned-${idx}`}
                                      reading={r}
                                      variety={g.v}
                                      locale={locale}
                                    />
                                  ))}
                              </div>
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </td>
                        )}
                        <td className="hidden py-2.5 pl-3 font-mono text-ink-muted lg:table-cell">
                          {g.v.year ?? "—"}
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>

            {subgroupFilter === "core" && missingCoreDialects.length > 0 && (
              <p className="text-[11px] text-ink-muted">
                {l(
                  `核心精校 11 腔中，本詞典暫未收錄（${missingCoreDialects.length}）：`,
                  `核心精校 11 腔中，本词典暂未收录（${missingCoreDialects.length}）：`,
                  `Not yet recorded in this dictionary (${missingCoreDialects.length} of the 11 curated core varieties): `,
                )}
                {missingCoreDialects
                  .map((dialect) => formatDialectName(dialect, locale))
                  .join(" · ")}
              </p>
            )}

            {!hasActiveListFilter && filteredGroups.length > INITIAL_CLDF_COUNT && (
              <button
                type="button"
                onClick={() => setShowAllCldf((v) => !v)}
                className="flex w-full items-center justify-center gap-1.5 border-t border-paper-border py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-paper hover:text-seal"
              >
                {showAllCldf ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    {t.showLessVarieties}
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    {t.showMoreVarieties(hiddenCount)}
                  </>
                )}
              </button>
            )}
          </div>
        </section>
      )}
    </EntryLayout>
  );
}
