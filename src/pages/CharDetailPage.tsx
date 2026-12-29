import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, ChevronDown, ChevronRight, ChevronUp, Flag, MapPin } from "lucide-react";
import type { CharRecord, CldfFormTuple, CldfVarietyMeta, Manifest, MoeEntry, NotationMode } from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { loadCldfCharForms, loadMoeEntry } from "../engine/dataLoader";
import { searchClient } from "../engine/searchClient";
import { describeReadingTones, formatCldfReading, formatHppSequence, stripTone } from "../engine/phonology";
import { generateHakkaVariants } from "../engine/variants";
import { formatDialectName, formatDialectNote } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { MoeVerbatimSection } from "../components/MoeVerbatimSection";
import { NotationPills } from "../components/NotationPills";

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
  openContribute: (trigger: ContributionTrigger) => void;
}

type SubgroupFilter = "all" | "core" | "yuetai" | "tingzhou" | "taiwan" | "island" | "hist" | "she";

interface GroupedVariety {
  lidx: number;
  v: CldfVarietyMeta;
  readings: Array<{ val: string; ipa: string; display: string }>;
  hasCoords: boolean;
}

const INITIAL_CLDF_COUNT = 20;
const LABIAL_INITIALS = new Set(["幫", "滂", "並", "明"]);
const IPA_MODES = new Set<NotationMode>(["ipa", "ipa_narrow", "ipa_value", "ipa_chao"]);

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
  const [cldfForms, setCldfForms] = useState<CldfFormTuple[]>([]);
  const [moeEntry, setMoeEntry] = useState<MoeEntry | null>(null);
  const [rec, setRec] = useState<CharRecord | null>(null);
  const [filterText, setFilterText] = useState("");
  const [subgroupFilter, setSubgroupFilter] = useState<SubgroupFilter>("all");
  const [showAllCldf, setShowAllCldf] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ lidx: number; seq: number } | null>(null);
  const mapSectionRef = useRef<HTMLElement>(null);

  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

  useEffect(() => {
    let alive = true;
    searchClient.getChar(props.char).then((record) => {
      if (alive) setRec(record);
    });
    return () => {
      alive = false;
    };
  }, [props.char, props.coreCharsReady]);

  useEffect(() => {
    let alive = true;
    setShowAllCldf(false);
    setFilterText("");
    setSubgroupFilter("all");
    setFocusRequest(null);
    setMoeEntry(null);
    loadCldfCharForms(props.char)
      .then((forms) => {
        if (alive) setCldfForms(forms);
      })
      .catch(() => {
        if (alive) setCldfForms([]);
      });
    loadMoeEntry(props.char)
      .then((moe) => {
        if (alive) setMoeEntry(moe);
      })
      .catch(() => {
        if (alive) setMoeEntry(null);
      });
    return () => {
      alive = false;
    };
  }, [props.char]);

  const cpHex = props.char.codePointAt(0)?.toString(16).toUpperCase() ?? "";
  const mcLabels =
    locale === "en"
      ? ["Initial", "Voicing", "Rime Grp", "Division", "Open/Round", "Tone"]
      : locale === "zh-Hans"
        ? ["声母", "清浊", "摄", "等", "开合", "声调"]
        : ["聲母", "清濁", "攝", "等", "開合", "聲調"];

  const activeDialectMeta = props.manifest.dialects.find((d) => d.slug === props.activeDialect);
  const activeReadings = rec?.r?.[props.activeDialect] ?? [];
  const activeFormatted = activeReadings.map((r) =>
    formatHppSequence(r, props.notation, props.activeDialect, {
      nlFuzzy: props.nlFuzzy,
      toneValues: activeDialectMeta?.toneValues,
    }),
  );

  const hakkaVariants = useMemo(() => {
    return generateHakkaVariants(props.char, 6).filter(
      (v) => v !== props.char && v !== rec?.s && v !== rec?.t,
    );
  }, [props.char, rec?.s, rec?.t]);

  const showIpaContrast = !IPA_MODES.has(props.notation);

  const { presentDialects, missingDialects } = useMemo(() => {
    const present: typeof props.manifest.dialects = [];
    const missing: typeof props.manifest.dialects = [];
    for (const dm of props.manifest.dialects) {
      const list = rec?.r?.[dm.slug] ?? [];
      if (list.length > 0 || dm.slug === props.activeDialect) {
        present.push(dm);
      } else {
        missing.push(dm);
      }
    }
    return { presentDialects: present, missingDialects: missing };
  }, [props.manifest.dialects, rec?.r, props.activeDialect]);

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
    for (const [lidx, val, ipa] of cldfForms) {
      const v = props.manifest.cldfVarieties[lidx];
      if (!v) continue;
      let pairSet = seenPair.get(lidx);
      if (!pairSet) {
        pairSet = new Set();
        seenPair.set(lidx, pairSet);
      }
      const key = `${val}\0${ipa}`;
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
      });
    }
    return [...map.values()];
  }, [cldfForms, props.manifest.cldfVarieties, props.notation, props.nlFuzzy]);

  const subgroupCounts = useMemo(() => {
    const keys: SubgroupFilter[] = ["all", "core", "yuetai", "tingzhou", "taiwan", "island", "hist", "she"];
    const counts = new Map<SubgroupFilter, number>();
    for (const k of keys) {
      counts.set(k, groupedVarieties.filter((g) => matchesSubgroup(g.v, k)).length);
    }
    return counts;
  }, [groupedVarieties]);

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

  const filteredGroups = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return groupedVarieties.filter((g) => {
      if (!matchesSubgroup(g.v, subgroupFilter)) return false;
      if (!q) return true;
      return (
        g.v.name.toLowerCase().includes(q) ||
        g.v.loc.toLowerCase().includes(q) ||
        g.v.subgroup.toLowerCase().includes(q) ||
        g.readings.some(
          (r) =>
            r.display.toLowerCase().includes(q) ||
            r.val.toLowerCase().includes(q) ||
            r.ipa.toLowerCase().includes(q),
        )
      );
    });
  }, [groupedVarieties, subgroupFilter, filterText]);

  const filteredReadingCount = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.readings.length, 0),
    [filteredGroups],
  );

  const visibleGroups =
    filterText.trim() || subgroupFilter !== "all" || showAllCldf
      ? filteredGroups
      : filteredGroups.slice(0, INITIAL_CLDF_COUNT);
  const hiddenCount = Math.max(0, filteredGroups.length - visibleGroups.length);

  const mcTooltip = rec?.mp
    ? rec.mp
        .map((val, i) => (val ? `${mcLabels[i]}：${val}` : ""))
        .filter(Boolean)
        .join(" · ")
    : undefined;

  const focusVarietyOnMap = (g: GroupedVariety) => {
    if (!g.hasCoords) return;
    setFocusRequest({ lidx: g.lidx, seq: Date.now() });
    mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="min-h-[calc(100vh-150px)] bg-paper-elevated">
      <article className="mx-auto grid max-w-[1160px] items-start gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[224px_1fr]">
        {/* Left Sticky Borderless Glyph Rail */}
        <aside className="space-y-6 lg:sticky lg:top-[76px]">
          <div className="text-center space-y-2.5">
            <div className="select-all font-serif text-[112px] font-normal leading-none text-ink sm:text-[124px]">
              {props.char}
            </div>
            {activeFormatted.length > 0 && (
              <div className="space-y-0.5">
                <div className="font-ipa text-[18px] font-medium text-seal leading-snug">
                  {activeFormatted.join(" · ")}
                </div>
                {activeDialectMeta && (
                  <div className="text-[11px] text-ink-muted">
                    {formatDialectName(activeDialectMeta, locale)}
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={props.onToggleBookmark}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] transition-colors ${
                  props.isBookmarked
                    ? "border-seal/40 bg-seal-soft text-seal"
                    : "border-paper-border text-ink-secondary hover:border-paper-borderStrong hover:text-ink"
                }`}
              >
                <Bookmark className={`h-3 w-3 ${props.isBookmarked ? "fill-current" : ""}`} />
                {props.isBookmarked ? t.savedBookmark : t.saveBookmark}
              </button>
              <button
                type="button"
                onClick={() =>
                  props.openContribute({
                    mode: "char-correction",
                    headword: props.char,
                    dialect: props.activeDialect,
                    currentReading: rec?.r?.[props.activeDialect]?.[0] ?? rec?.r?.huiyang?.[0] ?? "",
                  })
                }
                className="inline-flex items-center gap-1 rounded-full border border-paper-border px-3 py-1 text-[11px] text-seal transition-colors hover:border-seal/40 hover:bg-seal-soft"
              >
                <Flag className="h-3 w-3" />
                {l("糾音/補音", "纠音/补音", "Suggest reading")}
              </button>
            </div>
          </div>

          <dl className="divide-y divide-paper-border border-b border-t border-paper-border text-xs">
            <div className="flex items-center justify-between py-2">
              <dt className="text-ink-muted">{l("碼位", "码位", "Codepoint")}</dt>
              <dd className="font-mono text-ink">U+{cpHex}</dd>
            </div>
            {rec?.s && rec.s !== props.char && (
              <div className="flex items-center justify-between py-2">
                <dt className="text-ink-muted">{l("簡體", "简体", "Simp.")}</dt>
                <dd>
                  <button
                    type="button"
                    onClick={() => props.navigate(`/char/${encodeURIComponent(rec.s!)}`)}
                    className="font-serif text-sm text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                  >
                    {rec.s}
                  </button>
                </dd>
              </div>
            )}
            {rec?.t && rec.t !== props.char && (
              <div className="flex items-center justify-between py-2">
                <dt className="text-ink-muted">{l("繁體", "繁体", "Trad.")}</dt>
                <dd>
                  <button
                    type="button"
                    onClick={() => props.navigate(`/char/${encodeURIComponent(rec.t!)}`)}
                    className="font-serif text-sm text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                  >
                    {rec.t}
                  </button>
                </dd>
              </div>
            )}
            {hakkaVariants.length > 0 && (
              <div className="flex items-center justify-between gap-2 py-2">
                <dt className="text-ink-muted shrink-0">{l("異體／通假", "异体／通假", "Variants")}</dt>
                <dd className="flex flex-wrap justify-end gap-2">
                  {hakkaVariants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => props.navigate(`/char/${encodeURIComponent(v)}`)}
                      className="font-serif text-sm text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                    >
                      {v}
                    </button>
                  ))}
                </dd>
              </div>
            )}
            {rec?.mc && (
              <div className="flex items-center justify-between gap-2 py-2">
                <dt className="text-ink-muted shrink-0">{l("《廣韻》", "《广韵》", "Guangyun")}</dt>
                <dd className="flex flex-wrap items-center justify-end gap-1.5 text-right">
                  <span className="font-serif font-medium text-seal" title={mcTooltip}>
                    {rec.mc}
                  </span>
                  {rec.mcc && rec.mcc > 1 && (
                    <span
                      className="rounded bg-paper-warm px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary"
                      title={l(
                        `《廣韻》共收 ${rec.mcc} 個小韻地位，此處列出主音地位`,
                        `《广韵》共收 ${rec.mcc} 个小韵地位，此处列出主音地位`,
                        `${rec.mcc} Guangyun positions total; primary position shown`,
                      )}
                    >
                      {l(`共 ${rec.mcc} 音`, `共 ${rec.mcc} 音`, `${rec.mcc} pos.`)}
                    </span>
                  )}
                </dd>
              </div>
            )}
          </dl>

          {/* Compact 3x2 Middle Chinese breakdown */}
          {rec?.mp && (
            <div className="grid grid-cols-3 border border-paper-border rounded-lg overflow-hidden text-center">
              {rec.mp.map((val, i) => {
                const isLabialKaiheNa = i === 4 && !val && LABIAL_INITIALS.has(rec.mp![0]);
                return (
                  <div
                    key={mcLabels[i]}
                    className={`px-1.5 py-2 ${i >= 3 ? "border-t border-paper-border" : ""} ${
                      i % 3 !== 0 ? "border-l border-paper-border" : ""
                    }`}
                    title={isLabialKaiheNa ? l("唇音傳統不計開合", "唇音传统不计开合", "Labials traditionally unmarked for rounding") : undefined}
                  >
                    <div className="text-[10px] text-ink-muted">{mcLabels[i]}</div>
                    <div
                      className={`font-serif text-xs ${
                        isLabialKaiheNa ? "font-normal text-ink-muted" : "font-semibold text-ink"
                      }`}
                    >
                      {isLabialKaiheNa ? l("不計", "不计", "n/a") : val || "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(rec?.zh || rec?.en) && (
            <div className="space-y-1 text-xs leading-relaxed">
              {rec.zh && <p className="text-ink">{rec.zh}</p>}
              {rec.en && <p className="text-ink-secondary">{rec.en}</p>}
            </div>
          )}

          <div className="border-t border-paper-border pt-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {t.externalRefsTitle}
            </div>
            <div className="flex flex-col gap-1.5 text-xs text-ink-secondary">
              <a
                href="https://atlas.hakkacl.org"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-seal transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                {t.openInAtlas}
              </a>
              <a
                href={`https://www.moedict.tw/:${encodeURIComponent(props.char)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-seal transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                {l("萌典・客語", "萌典・客语", "Moedict (Hakka)")}
              </a>
              <a
                href={`https://zh.wiktionary.org/wiki/${encodeURIComponent(props.char)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-seal transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                {l("中文維基詞典", "中文维基词典", "ZH Wiktionary")}
              </a>
              <a
                href={`https://ytenx.org/zim?dzih=${encodeURIComponent(props.char)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-seal transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                {l("韻典網", "韵典网", "Ytenx")}
              </a>
              <a
                href={`https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=${cpHex}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-seal transition-colors"
              >
                <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                Unihan U+{cpHex}
              </a>
            </div>
          </div>
        </aside>

        {/* Right Main Phonology Column */}
        <div className="min-w-0 space-y-10">
          {/* 10+1 Core Dialects — focused phonological comparison */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {t.dialectMatrixTitle}
              </h2>
              <NotationPills notation={props.notation} setNotation={props.setNotation} />
            </div>

            <div className="overflow-x-auto rounded-lg border border-paper-border">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-paper-border bg-paper/70 text-[11px] text-ink-muted">
                    <th className="px-4 py-2.5 font-medium">{l("方言腔", "方言腔", "Dialect")}</th>
                    <th className="px-4 py-2.5 font-medium">{l("讀音", "读音", "Reading")}</th>
                    <th className="px-4 py-2.5 font-medium">{l("本字調類", "本字调类", "Tone")}</th>
                    {showIpaContrast && (
                      <th className="hidden sm:table-cell px-4 py-2.5 font-medium">
                        {l("IPA 對照", "IPA 对照", "IPA")}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-border/70">
                  {!props.coreCharsReady && !rec ? (
                    <tr>
                      <td colSpan={showIpaContrast ? 4 : 3} className="px-4 py-6 text-center text-xs text-ink-muted">
                        {t.loadingIndex}
                      </td>
                    </tr>
                  ) : (
                    presentDialects.map((dm) => {
                      const list = rec?.r?.[dm.slug] ?? [];
                      const active = dm.slug === props.activeDialect;
                      const toneDesc = describeReadingTones(list, dm.toneValues, locale);
                      return (
                        <tr
                          key={dm.slug}
                          onClick={() => props.setActiveDialect(dm.slug)}
                          title={formatDialectNote(dm, locale)}
                          className={`cursor-pointer transition-colors ${
                            active ? "bg-seal-soft/50" : "hover:bg-paper/60"
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-ink">
                            {formatDialectName(dm, locale)}
                          </td>
                          <td className="px-4 py-2.5 font-ipa text-[16px] text-seal">
                            {list.length > 0 ? (
                              list
                                .map((r) =>
                                  formatHppSequence(r, props.notation, dm.slug, {
                                    nlFuzzy: props.nlFuzzy,
                                    toneValues: dm.toneValues,
                                  }),
                                )
                                .join(" · ")
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-xs text-ink-secondary">
                            {toneDesc || <span className="text-ink-muted">—</span>}
                          </td>
                          {showIpaContrast && (
                            <td className="hidden sm:table-cell whitespace-nowrap px-4 py-2.5 font-ipa text-[13px] text-ink-muted">
                              {list.length > 0
                                ? list
                                    .map((r) =>
                                      formatHppSequence(r, "ipa_value", dm.slug, {
                                        nlFuzzy: props.nlFuzzy,
                                        toneValues: dm.toneValues,
                                      }),
                                    )
                                    .join(" · ")
                                : "—"}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {rec && missingDialects.length > 0 && (
              <p className="text-[11px] text-ink-muted">
                {l(
                  `未收錄（${missingDialects.length}）：`,
                  `未收录（${missingDialects.length}）：`,
                  `Unattested (${missingDialects.length}): `,
                )}
                {missingDialects.map((d) => formatDialectName(d, locale)).join(" · ")}
              </p>
            )}
          </section>

          {moeEntry && (
            <MoeVerbatimSection
              entry={moeEntry}
              navigate={props.navigate}
              notation={props.notation}
              nlFuzzy={props.nlFuzzy}
              showHeading
            />
          )}

          {/* 229-Variety Interactive Micro-Map */}
          <section ref={mapSectionRef} className="space-y-3 scroll-mt-20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.microMapTitle}
                </h2>
                {t.microMapSub && <p className="mt-1 text-xs text-ink-muted">{t.microMapSub}</p>}
              </div>
              <NotationPills notation={props.notation} setNotation={props.setNotation} />
            </div>
            <Suspense
              fallback={
                <div className="flex h-[380px] items-center justify-center rounded-xl border border-paper-border bg-paper text-xs text-ink-muted sm:h-[440px]">
                  Loading map…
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
                focusRequest={focusRequest}
                onSelectVariety={(name) => {
                  setSubgroupFilter("all");
                  setFilterText(name);
                }}
              />
            </Suspense>
          </section>

          {/* Related Compounds — grouped by reading on polyphonic chars */}
          {rec?.cw && rec.cw.length > 0 && (
            <section className="border-t border-paper-border pt-6">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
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
                <div className="space-y-3">
                  {compoundGroups.map((grp) => (
                    <div
                      key={grp.syl ?? "__other"}
                      className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-4"
                    >
                      <span className="w-fit shrink-0 rounded-full border border-paper-border bg-paper px-2.5 py-0.5 font-ipa text-xs font-medium text-seal">
                        {grp.syl
                          ? formatHppSequence(grp.syl, props.notation, props.activeDialect, {
                              nlFuzzy: props.nlFuzzy,
                              toneValues: activeDialectMeta?.toneValues,
                            })
                          : l("其他", "其他", "Other")}
                      </span>
                      <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                        {grp.words.map((cw) => (
                          <button
                            key={cw}
                            type="button"
                            onClick={() => props.navigate(`/word/${encodeURIComponent(cw)}`)}
                            className="font-serif text-lg text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                          >
                            {cw}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {rec.cw.map((cw) => (
                    <button
                      key={cw}
                      type="button"
                      onClick={() => props.navigate(`/word/${encodeURIComponent(cw)}`)}
                      className="font-serif text-lg text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                    >
                      {cw}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* All CLDF Varieties — aggregated per unique point with subgroup pills & table->map link */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                {l(
                  `${t.allVarietiesTitle} · ${filteredGroups.length} 點（${filteredReadingCount} 條讀音）`,
                  `${t.allVarietiesTitle} · ${filteredGroups.length} 点（${filteredReadingCount} 条读音）`,
                  `${t.allVarietiesTitle} · ${filteredGroups.length} points (${filteredReadingCount} readings)`,
                )}
              </h2>
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={t.filterVarietiesPlaceholder}
                className="w-full max-w-xs rounded-full border border-paper-border bg-paper px-3.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
              />
            </div>

            {subgroupPills.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {subgroupPills.map((pill) => {
                  const active = subgroupFilter === pill.key;
                  const count = subgroupCounts.get(pill.key) ?? 0;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setSubgroupFilter(pill.key)}
                      className={`rounded-full border px-2.5 py-0.5 transition-colors ${
                        active
                          ? "border-seal/50 bg-seal-soft font-medium text-seal"
                          : "border-paper-border bg-paper text-ink-secondary hover:border-paper-borderStrong hover:text-ink"
                      }`}
                    >
                      {pill.label}
                      <span className="ml-1 font-mono text-[10px] opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="overflow-hidden rounded-lg border border-paper-border">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-paper-border bg-paper/70 text-ink-muted">
                      <th className="px-4 py-2.5 font-medium">{l("方言點", "方言点", "Variety")}</th>
                      <th className="px-4 py-2.5 font-medium">{l("地區 / 支系", "地区 / 支系", "Region / Subgroup")}</th>
                      <th className="px-4 py-2.5 font-medium">{l("讀音", "读音", "Reading")}</th>
                      <th className="px-4 py-2.5 font-medium">{l("年份", "年份", "Year")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-border/60">
                    {visibleGroups.map((g) => {
                      const isFocused = focusRequest?.lidx === g.lidx;
                      return (
                        <tr
                          key={g.lidx}
                          onClick={() => focusVarietyOnMap(g)}
                          className={`${g.hasCoords ? "cursor-pointer" : ""} transition-colors ${
                            isFocused ? "bg-seal-soft/45" : "hover:bg-paper/60"
                          }`}
                          title={g.hasCoords ? l("點擊在地圖上定位", "点击在地图上定位", "Click to locate on map") : undefined}
                        >
                          <td className="whitespace-nowrap px-4 py-2 font-medium text-ink">
                            <span className="inline-flex items-center gap-1">
                              {g.hasCoords && <MapPin className="h-3 w-3 shrink-0 text-ink-muted/70" />}
                              <span>{g.v.name}</span>
                            </span>
                            {g.v.isHist && (
                              <span className="ml-1.5 rounded bg-ochre-soft px-1 text-[9px] text-ochre">
                                {l("歷史", "历史", "Hist.")}
                              </span>
                            )}
                            {g.v.isShe && (
                              <span className="ml-1.5 rounded bg-malachite-soft px-1 text-[9px] text-malachite">
                                {l("畬", "畲", "She")}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-ink-muted">{g.v.loc || g.v.subgroup}</td>
                          <td className="px-4 py-2">
                            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                              {g.readings.map((r, idx) => {
                                const rawRef = !IPA_MODES.has(props.notation) ? r.val || r.ipa : r.ipa;
                                const strippedVal = stripTone(r.val).replace(/\s+/g, "");
                                const showRef = !IPA_MODES.has(props.notation)
                                  ? Boolean(rawRef) && rawRef !== r.display
                                  : Boolean(r.ipa) && r.ipa.replace(/\s+/g, "") !== strippedVal;
                                return (
                                  <span key={`${r.val}-${r.ipa}-${idx}`} className="inline-flex items-baseline gap-1">
                                    <span className="font-ipa text-[13px] font-medium text-seal">
                                      {r.display}
                                    </span>
                                    {showRef && (
                                      <span className="font-ipa text-[11px] text-ink-muted">/{rawRef}/</span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-4 py-2 font-mono text-ink-muted">{g.v.year ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {!filterText.trim() && subgroupFilter === "all" && filteredGroups.length > INITIAL_CLDF_COUNT && (
                <button
                  type="button"
                  onClick={() => setShowAllCldf((v) => !v)}
                  className="flex w-full items-center justify-center gap-1.5 border-t border-paper-border bg-paper/50 py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-paper-warm hover:text-seal"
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
        </div>
      </article>
    </div>
  );
}
