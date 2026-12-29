import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Bookmark, ChevronDown, ChevronRight, ChevronUp, Flag } from "lucide-react";
import type { CharRecord, CldfFormTuple, Manifest, MoeEntry, NotationMode } from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { loadCldfCharForms, loadMoeEntry } from "../engine/dataLoader";
import { searchClient } from "../engine/searchClient";
import { formatHppSequence } from "../engine/phonology";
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

const INITIAL_CLDF_COUNT = 20;

export function CharDetailPage(props: Props) {
  const { t, locale } = useI18n();
  const [cldfForms, setCldfForms] = useState<CldfFormTuple[]>([]);
  const [moeEntry, setMoeEntry] = useState<MoeEntry | null>(null);
  const [rec, setRec] = useState<CharRecord | null>(null);
  const [filterText, setFilterText] = useState("");
  const [showAllCldf, setShowAllCldf] = useState(false);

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

  const filteredCldf = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return cldfForms.filter(([lidx, val, ipa]) => {
      if (!q) return true;
      const v = props.manifest.cldfVarieties[lidx];
      if (!v) return false;
      return (
        v.name.toLowerCase().includes(q) ||
        v.loc.toLowerCase().includes(q) ||
        v.subgroup.toLowerCase().includes(q) ||
        val.toLowerCase().includes(q) ||
        ipa.toLowerCase().includes(q)
      );
    });
  }, [cldfForms, filterText, props.manifest.cldfVarieties]);

  const visibleCldf =
    filterText.trim() || showAllCldf
      ? filteredCldf
      : filteredCldf.slice(0, INITIAL_CLDF_COUNT);
  const hiddenCount = Math.max(0, filteredCldf.length - visibleCldf.length);

  return (
    <div className="min-h-[calc(100vh-150px)] bg-paper-elevated">
      <article className="mx-auto grid max-w-[1160px] items-start gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[220px_1fr]">
          {/* Left Sticky Borderless Glyph Rail (jyut.net homage) */}
          <aside className="space-y-6 lg:sticky lg:top-[76px]">
            <div className="text-center space-y-2">
              <div className="select-all font-serif text-[112px] font-normal leading-none text-ink sm:text-[124px]">
                {props.char}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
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
                  {locale === "en" ? "Suggest reading" : locale === "zh-Hans" ? "纠音/补音" : "糾音/補音"}
                </button>
              </div>
            </div>

            <dl className="divide-y divide-paper-border border-b border-t border-paper-border text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-ink-muted">
                  {locale === "en" ? "Codepoint" : locale === "zh-Hans" ? "码位" : "碼位"}
                </dt>
                <dd className="font-mono text-ink">U+{cpHex}</dd>
              </div>
              {rec?.s && rec.s !== props.char && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-ink-muted">
                    {locale === "en" ? "Simp." : locale === "zh-Hans" ? "简体" : "簡體"}
                  </dt>
                  <dd className="font-serif text-sm text-ink">{rec.s}</dd>
                </div>
              )}
              {rec?.t && rec.t !== props.char && (
                <div className="flex items-center justify-between py-2">
                  <dt className="text-ink-muted">
                    {locale === "en" ? "Trad." : locale === "zh-Hans" ? "繁体" : "繁體"}
                  </dt>
                  <dd className="font-serif text-sm text-ink">{rec.t}</dd>
                </div>
              )}
              {rec?.mc && (
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-ink-muted shrink-0">
                    {locale === "en" ? "Guangyun" : locale === "zh-Hans" ? "《广韵》" : "《廣韻》"}
                  </dt>
                  <dd className="font-serif font-medium text-seal text-right">{rec.mc}</dd>
                </div>
              )}
            </dl>

            {/* Compact 3x2 Middle Chinese breakdown */}
            {rec?.mp && (
              <div className="grid grid-cols-3 border border-paper-border rounded-lg overflow-hidden text-center">
                {rec.mp.map((val, i) => (
                  <div
                    key={mcLabels[i]}
                    className={`px-1.5 py-2 ${i >= 3 ? "border-t border-paper-border" : ""} ${
                      i % 3 !== 0 ? "border-l border-paper-border" : ""
                    }`}
                  >
                    <div className="text-[10px] text-ink-muted">{mcLabels[i]}</div>
                    <div className="font-serif text-xs font-semibold text-ink">{val || "—"}</div>
                  </div>
                ))}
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
                  {locale === "en" ? "Moedict (Hakka)" : locale === "zh-Hans" ? "萌典・客语" : "萌典・客語"}
                </a>
                <a
                  href={`https://zh.wiktionary.org/wiki/${encodeURIComponent(props.char)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-seal transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                  {locale === "en" ? "ZH Wiktionary" : locale === "zh-Hans" ? "中文维基词典" : "中文維基詞典"}
                </a>
                <a
                  href={`https://ytenx.org/zim?dzih=${encodeURIComponent(props.char)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-seal transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5 text-ink-muted" />
                  {locale === "en" ? "Ytenx" : locale === "zh-Hans" ? "韵典网" : "韻典網"}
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
            {/* 10+1 Core Dialects — flat jyut.net hairline table */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.dialectMatrixTitle}
                </h2>
                <NotationPills notation={props.notation} setNotation={props.setNotation} />
              </div>

              <div className="overflow-x-auto rounded-lg border border-paper-border">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-paper-border bg-paper/70 text-[11px] text-ink-muted">
                      <th className="px-4 py-2.5 font-medium">
                        {locale === "en" ? "Dialect" : locale === "zh-Hans" ? "方言腔" : "方言腔"}
                      </th>
                      <th className="px-4 py-2.5 font-medium">
                        {locale === "en" ? "Reading" : locale === "zh-Hans" ? "读音" : "讀音"}
                      </th>
                      <th className="hidden sm:table-cell px-4 py-2.5 font-medium">
                        {locale === "en" ? "Pitch" : locale === "zh-Hans" ? "调值" : "調值"}
                      </th>
                      <th className="hidden md:table-cell px-4 py-2.5 font-medium">
                        {locale === "en" ? "Notes" : locale === "zh-Hans" ? "注释" : "註釋"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-border/70">
                    {!props.coreCharsReady && !rec ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-xs text-ink-muted">
                          {t.loadingIndex}
                        </td>
                      </tr>
                    ) : props.manifest.dialects.map((dm) => {
                      const list = rec?.r?.[dm.slug] ?? [];
                      const active = dm.slug === props.activeDialect;
                      return (
                        <tr
                          key={dm.slug}
                          onClick={() => props.setActiveDialect(dm.slug)}
                          className={`cursor-pointer transition-colors ${
                            active ? "bg-seal-soft/50" : "hover:bg-paper/60"
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-ink">
                            {formatDialectName(dm, locale)}
                          </td>
                          <td className="px-4 py-2.5 font-ipa text-[16px] text-seal">
                            {list.length > 0
                              ? list
                                  .map((r) =>
                                    formatHppSequence(r, props.notation, dm.slug, {
                                      nlFuzzy: props.nlFuzzy,
                                      toneValues: dm.toneValues,
                                    }),
                                  )
                                  .join(" · ")
                              : <span className="text-ink-muted">—</span>}
                          </td>
                          <td className="hidden sm:table-cell whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-ink-muted">
                            {Object.values(dm.toneValues).join("/")}
                          </td>
                          <td className="hidden md:table-cell px-4 py-2.5 text-xs text-ink-secondary">
                            {formatDialectNote(dm, locale)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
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
            <section className="space-y-3">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.microMapTitle}
                </h2>
                {t.microMapSub && <p className="mt-1 text-xs text-ink-muted">{t.microMapSub}</p>}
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
                  onSelectVariety={(name) => setFilterText(name)}
                />
              </Suspense>
            </section>

            {/* Related Compounds — inline typographic flow */}
            {rec?.cw && rec.cw.length > 0 && (
              <section className="border-t border-paper-border pt-6">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.compoundsTitle}
                </h2>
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
              </section>
            )}

            {/* All 229 CLDF Varieties — Progressive Disclosure (jyut.net style) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {t.allVarietiesTitle} ({filteredCldf.length})
                </h2>
                <input
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder={t.filterVarietiesPlaceholder}
                  className="w-full max-w-xs rounded-full border border-paper-border bg-paper px-3.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                />
              </div>

              <div className="overflow-hidden rounded-lg border border-paper-border">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-paper-border bg-paper/70 text-ink-muted">
                        <th className="px-4 py-2.5 font-medium">
                          {locale === "en" ? "Variety" : locale === "zh-Hans" ? "方言点" : "方言點"}
                        </th>
                        <th className="px-4 py-2.5 font-medium">
                          {locale === "en" ? "Region / Subgroup" : locale === "zh-Hans" ? "地区 / 支系" : "地區 / 支系"}
                        </th>
                        <th className="px-4 py-2.5 font-medium">
                          {locale === "en" ? "Source form" : locale === "zh-Hans" ? "原文记音" : "原文記音"}
                        </th>
                        <th className="px-4 py-2.5 font-medium">CLTS / IPA</th>
                        <th className="px-4 py-2.5 font-medium">
                          {locale === "en" ? "Year" : "年份"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-border/60">
                      {visibleCldf.map(([lidx, val, ipa], idx) => {
                        const v = props.manifest.cldfVarieties[lidx];
                        if (!v) return null;
                        return (
                          <tr key={`${lidx}-${idx}`} className="hover:bg-paper/60">
                            <td className="whitespace-nowrap px-4 py-2 font-medium text-ink">
                              {v.name}
                              {v.isHist && (
                                <span className="ml-1.5 rounded bg-ochre-soft px-1 text-[9px] text-ochre">
                                  {locale === "en" ? "Hist." : locale === "zh-Hans" ? "历史" : "歷史"}
                                </span>
                              )}
                              {v.isShe && (
                                <span className="ml-1.5 rounded bg-malachite-soft px-1 text-[9px] text-malachite">
                                  {locale === "en" ? "She" : locale === "zh-Hans" ? "畲" : "畬"}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2 text-ink-muted">{v.loc || v.subgroup}</td>
                            <td className="px-4 py-2 font-mono text-ink-secondary">{val}</td>
                            <td className="px-4 py-2 font-ipa text-seal">{ipa}</td>
                            <td className="px-4 py-2 font-mono text-ink-muted">{v.year ?? "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {!filterText.trim() && filteredCldf.length > INITIAL_CLDF_COUNT && (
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
