import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type {
  HistLexEntry,
  HistLexSourceBlock,
  HistLexSourceId,
  HistLexSubentry,
  Locale,
  NotationMode,
} from "../types";
import { formatHistLexReading } from "../engine/phonology";
import { useI18n } from "../i18n/messages";
import { DictSourceBlock } from "./DictSourceBlock";

interface SourceMeta {
  titleZhHant: string;
  titleZhHans: string;
  titleEn: string;
  shortZhHant: string;
  shortZhHans: string;
  shortEn: string;
  dialectZhHant: string;
  dialectZhHans: string;
  dialectEn: string;
  licenseZhHant: string;
  licenseZhHans: string;
  licenseEn: string;
}

export const HIST_LEX_SOURCE_META: Record<HistLexSourceId, SourceMeta> = {
  rey1926: {
    titleZhHant: "雷卻利《客法大辭典》（1926 · 嘉應州）",
    titleZhHans: "雷却利《客法大辞典》（1926 · 嘉应州）",
    titleEn: "Ch. Rey, Dictionnaire Chinois-Français dialecte Hac-ka (1926 · Jiaying)",
    shortZhHant: "雷卻利《客法大辭典》（1926）",
    shortZhHans: "雷却利《客法大辞典》（1926）",
    shortEn: "Rey (1926)",
    dialectZhHant: "嘉應",
    dialectZhHans: "嘉应",
    dialectEn: "Jiaying",
    licenseZhHant: "公有領域",
    licenseZhHans: "公有领域",
    licenseEn: "Public Domain",
  },
  maciver1926: {
    titleZhHant: "紀多納、瑪堅繡《客英大辭典》（1926 · 嘉應州）",
    titleZhHans: "纪多纳、玛坚绣《客英大辞典》（1926 · 嘉应州）",
    titleEn: "D. MacIver & M. C. MacKenzie, A Chinese-English Dictionary: Hakka-Dialect (1926)",
    shortZhHant: "紀多納／瑪堅繡《客英大辭典》（1926）",
    shortZhHans: "纪多纳／玛坚绣《客英大辞典》（1926）",
    shortEn: "MacIver & MacKenzie (1926)",
    dialectZhHant: "嘉應",
    dialectZhHans: "嘉应",
    dialectEn: "Jiaying",
    licenseZhHant: "公有領域",
    licenseZhHans: "公有领域",
    licenseEn: "Public Domain",
  },
  schaank1897: {
    titleZhHant: "《陸豐方言》（1897）",
    titleZhHans: "《陆丰方言》（1897）",
    titleEn: "S. H. Schaank, Het Loeh-Foeng-Dialect (1897)",
    shortZhHant: "《陸豐方言》（1897）",
    shortZhHans: "《陆丰方言》（1897）",
    shortEn: "Schaank (1897)",
    dialectZhHant: "陸豐",
    dialectZhHans: "陆丰",
    dialectEn: "Lufeng",
    licenseZhHant: "公有領域",
    licenseZhHans: "公有领域",
    licenseEn: "Public Domain",
  },
};

export function scoreHistLexSource(block: HistLexSourceBlock): number {
  let score = 0;
  for (const sense of block.senses) {
    score += sense.dmg ? 2 : 8;
    for (const ex of sense.ex ?? []) {
      score += ex.dmg ? 1 : 5;
    }
    const litCount = Math.min(sense.litCount ?? sense.litEx?.length ?? 0, 6);
    score += litCount * 2;
    if (sense.gZh?.trim() && !sense.dmg) {
      score += 4;
    }
    const glossText = sense.gZh?.trim() || sense.g?.trim() || "";
    score += Math.min(Array.from(glossText).length, 80) * (sense.dmg ? 0.05 : 0.25);
  }
  return score;
}

export function rankHistLexSources(
  sources: HistLexSourceBlock[],
  locale: Locale = "zh-Hant",
): HistLexSourceBlock[] {
  return sources
    .map((block, idx) => ({ block, idx, score: scoreHistLexSource(block) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (locale === "en") {
        const aMac = a.block.src === "maciver1926" ? 1 : 0;
        const bMac = b.block.src === "maciver1926" ? 1 : 0;
        if (bMac !== aMac) return bMac - aMac;
      }
      return a.idx - b.idx;
    })
    .map((item) => item.block);
}

const REY_CITE_LABELS: Record<string, { zhHant: string; zhHans: string; en: string }> = {
  "V.S.": { zhHant: "聖人言行", zhHans: "圣人言行", en: "Vie des Saints" },
  "Pr.": { zhHant: "聖教日課", zhHans: "圣教日课", en: "Livre de prières" },
  "V.J.": { zhHant: "耶穌言行", zhHans: "耶稣言行", en: "Vie de Jésus" },
  "I.J.": { zhHant: "遵主聖範", zhHans: "遵主圣范", en: "Imitation de Jésus" },
  "Cat.": { zhHant: "要理問答", zhHans: "要理问答", en: "Catéchisme" },
  "Rev.": { zhHant: "聖教雜誌", zhHans: "圣教杂志", en: "Revue catholique" },
  "H.S.": { zhHant: "聖綱鑑小略", zhHans: "圣纲鉴小略", en: "Histoire sainte" },
  "R.S.": { zhHant: "聖教理證", zhHans: "圣教理证", en: "Réfutation des sup." },
  "D.R.": { zhHant: "天主教", zhHans: "天主教", en: "Divina Religio" },
  "Ep.": { zhHant: "四字經文", zhHans: "四字经文", en: "Épitomée" },
  "D.C.": { zhHant: "聖教切要", zhHans: "圣教切要", en: "Doctrine catholique" },
  "C.P.": { zhHant: "聖教四牌", zhHans: "圣教四牌", en: "Contre les Prot." },
  "L.": { zhHant: "國文", zhHans: "国文", en: "Littérature" },
  "l.": { zhHant: "書面語", zhHans: "书面语", en: "Littéraire" },
  "J.": { zhHant: "報刊", zhHans: "报刊", en: "Journaux" },
};

export function formatHistCitationTag(tag: string, locale: Locale): string {
  const norm = tag.replace(/\s+/g, "").replace(/\.$/, "") + ".";
  const hit = REY_CITE_LABELS[norm] ?? REY_CITE_LABELS[tag.trim()];
  if (!hit) return tag.trim();
  return locale === "en" ? hit.en : locale === "zh-Hans" ? hit.zhHans : hit.zhHant;
}

interface Props {
  entry: HistLexEntry;
  navigate: (path: string) => void;
  notation: NotationMode;
  nlFuzzy?: boolean;
  separated?: boolean;
  collapseExtra?: boolean;
  requestedHeadword?: string;
}

export function HistLexVerbatimSection({
  entry,
  navigate,
  notation,
  nlFuzzy = false,
  separated = false,
  collapseExtra = false,
  requestedHeadword,
}: Props) {
  const { locale } = useI18n();
  const [expandedLit, setExpandedLit] = useState<Record<string, boolean>>({});

  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

  const toggleLit = (key: string) => {
    setExpandedLit((cur) => ({ ...cur, [key]: !cur[key] }));
  };

  const ranked = rankHistLexSources(entry.sources, locale);
  if (ranked.length === 0) return null;

  const primaryBlock = ranked[0];
  const extraBlocks = ranked.slice(1);

  const renderSourceBlock = (
    block: HistLexSourceBlock,
    bIdx: number,
    isSeparated: boolean,
    assignAnchorId: boolean,
  ) => {
        const meta = HIST_LEX_SOURCE_META[block.src];
        const title =
          locale === "en"
            ? meta.titleEn
            : locale === "zh-Hans"
              ? meta.titleZhHans
              : meta.titleZhHant;
        const dialectLabel =
          locale === "en"
            ? meta.dialectEn
            : locale === "zh-Hans"
              ? meta.dialectZhHans
              : meta.dialectZhHant;
        const license =
          locale === "en"
            ? meta.licenseEn
            : locale === "zh-Hans"
              ? meta.licenseZhHans
              : meta.licenseZhHant;
        const pages = [
          ...new Set(block.senses.map((s) => s.p).filter((p): p is number => typeof p === "number")),
        ];
        const pageStr = pages.length > 0 ? `p.${pages.join(", ")}` : "";
        const hasZhRef = block.senses.some((s) => Boolean(s.gZh));
        const showNum = block.senses.length > 1;

        const renderSubGloss = (ex: HistLexSubentry, senseLang: "fr" | "en", isLit = false) => {
          const zh = ex.gZh?.trim();
          const showDmgPill = Boolean(ex.dmg && zh && !/殘缺|無法辨識/.test(zh));
          const dmgPill = showDmgPill ? (
            <span className="ml-1.5 inline-block rounded border border-paper-border px-1 py-0.5 align-middle text-[11px] leading-none text-ink-muted">
              {l("殘缺", "残缺", "damaged")}
            </span>
          ) : null;
          if (!zh) {
            return (
              <p
                lang={senseLang}
                className={
                  isLit
                    ? "text-xs text-ink-secondary/90"
                    : "text-xs leading-relaxed text-ink-secondary"
                }
              >
                {ex.g}
              </p>
            );
          }
          if (locale === "en") {
            return (
              <div className="space-y-0.5">
                <p
                  lang={senseLang}
                  className={
                    isLit
                      ? "text-xs text-ink-secondary/90"
                      : "text-xs leading-relaxed text-ink-secondary"
                  }
                >
                  {ex.g}
                </p>
                <p lang="zh-Hant" className="text-[11px] leading-relaxed text-ink-muted">
                  {zh}
                  {dmgPill}
                </p>
              </div>
            );
          }
          return (
            <div className="space-y-0.5">
              <p
                lang="zh-Hant"
                className={
                  isLit
                    ? "text-xs text-ink-secondary/90"
                    : "text-xs leading-relaxed text-ink-secondary"
                }
              >
                {zh}
                {dmgPill}
              </p>
              <p lang={senseLang} className="text-[11px] leading-relaxed text-ink-muted">
                {ex.g}
              </p>
            </div>
          );
        };

        const metaNode = (
          <>
            {requestedHeadword && requestedHeadword !== entry.title && (
              <>
                <span>
                  {l("異形詞「", "异形词「", "variant “")}
                  <button
                    type="button"
                    onClick={() => navigate(`/word/${encodeURIComponent(entry.title)}`)}
                    className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                  >
                    {entry.title}
                  </button>
                  {l("」", "」", "”")}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {pageStr && (
              <>
                <span>{pageStr}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {hasZhRef ? (
              <>
                <span>{l("原書公有領域", "原书公有领域", "Public Domain")}</span>
                <span aria-hidden="true">·</span>
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                  title={l(
                    "繁體中文釋義據原書外文譯出，僅供參考；以原書原文為準（中譯以 CC BY 4.0 釋出）",
                    "繁体中文释义据原书外文译出，仅供参考；以原书原文为准（中译以 CC BY 4.0 释出）",
                    "Reference Traditional Chinese translation from the original text; original text is authoritative (ZH licensed under CC BY 4.0)",
                  )}
                >
                  {l("參考中譯 CC BY 4.0", "参考中译 CC BY 4.0", "Ref. ZH CC BY 4.0")}
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="https://github.com/HakkaCL/Hakka-Historical-Dicts"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                >
                  {l("整理本 ↗", "整理本 ↗", "Edition ↗")}
                </a>
              </>
            ) : (
              <>
                <span>{license}</span>
                <span aria-hidden="true">·</span>
                <a
                  href="https://github.com/HakkaCL/Hakka-Historical-Dicts"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                >
                  {l("整理本 ↗", "整理本 ↗", "Edition ↗")}
                </a>
              </>
            )}
          </>
        );

        return (
          <DictSourceBlock
            key={`${block.src}-${bIdx}`}
            id={assignAnchorId ? "hist-lex" : undefined}
            title={title}
            meta={metaNode}
            separated={isSeparated}
          >
            <div className="space-y-4">
              {block.senses.map((sense, sIdx) => {
                const litKey = `${block.src}-${sIdx}`;
                const litOpen = Boolean(expandedLit[litKey]);
                const litTotal = sense.litCount ?? sense.litEx?.length ?? 0;

                const senseZh = sense.gZh?.trim();
                const showSenseDmgPill = Boolean(
                  sense.dmg && senseZh && !/殘缺|無法辨識/.test(senseZh),
                );
                const senseDmgPill = showSenseDmgPill ? (
                  <span className="ml-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[11px] font-medium leading-none text-ink-muted">
                    {l("原文殘缺", "原文残缺", "damaged")}
                  </span>
                ) : null;

                const body = (
                  <div className="space-y-2">
                    {senseZh ? (
                      locale === "en" ? (
                        <div className="space-y-1">
                          <div className="text-[16px] leading-relaxed text-ink">
                            <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle font-mono text-[11px] font-medium uppercase leading-none text-ink-secondary">
                              {sense.l}
                            </span>
                            <span lang={sense.l}>{sense.g}</span>
                          </div>
                          <p className="text-[13px] leading-relaxed text-ink-secondary">
                            <span className="mr-1.5 inline-block rounded border border-paper-borderStrong px-1 py-0.5 align-middle text-[11px] font-medium leading-none text-ink-muted">
                              中
                            </span>
                            <span lang="zh-Hant">{senseZh}</span>
                            {senseDmgPill}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="text-[16px] leading-relaxed text-ink" lang="zh-Hant">
                            <span>{senseZh}</span>
                            {senseDmgPill}
                          </div>
                          <p className="text-[13px] leading-relaxed text-ink-secondary">
                            <span className="mr-1.5 inline-block rounded border border-paper-borderStrong px-1 py-0.5 align-middle font-mono text-[11px] font-medium uppercase leading-none text-ink-muted">
                              {sense.l}
                            </span>
                            <span lang={sense.l}>{sense.g}</span>
                          </p>
                        </div>
                      )
                    ) : (
                      <div className="text-[16px] leading-relaxed text-ink">
                        <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle font-mono text-[11px] font-medium uppercase leading-none text-ink-secondary">
                          {sense.l}
                        </span>
                        <span lang={sense.l}>{sense.g}</span>
                      </div>
                    )}

                    {sense.ex && sense.ex.length > 0 && (
                      <div className="space-y-2 pt-0.5">
                        {sense.ex.map((ex, eIdx) => (
                          <blockquote
                            key={eIdx}
                            className="space-y-0.5 border-l-2 border-paper-border pl-3.5"
                          >
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-serif text-[15px] leading-relaxed text-ink">
                                {ex.h}
                              </span>
                              {ex.hpp ? (
                                <>
                                  <span className="font-ipa text-[13px] text-ink-secondary">
                                    {formatHistLexReading(ex.hpp, notation, nlFuzzy)}
                                  </span>
                                  {ex.r && (
                                    <span
                                      className="font-ipa text-[11px] text-ink-muted"
                                      title={l("原書注音", "原书注音", "Original romanization")}
                                    >
                                      （<span className="italic">{ex.r}</span>）
                                    </span>
                                  )}
                                </>
                              ) : (
                                ex.r && (
                                  <span className="font-ipa text-[12px] italic text-ink-muted">
                                    {ex.r}
                                  </span>
                                )
                              )}
                            </div>
                            {renderSubGloss(ex, sense.l, false)}
                          </blockquote>
                        ))}
                      </div>
                    )}

                    {sense.litEx && sense.litEx.length > 0 && (
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => toggleLit(litKey)}
                          className="inline-flex items-center gap-1 text-[11px] text-ink-muted transition-colors hover:text-seal"
                        >
                          {litOpen ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                          <span>
                            {l(
                              `文言書證（${litTotal}）`,
                              `文言书证（${litTotal}）`,
                              `Literary citations (${litTotal})`,
                            )}
                          </span>
                        </button>

                        {litOpen && (
                          <div className="mt-2 space-y-2 pl-4">
                            {sense.litEx.map((ex, eIdx) => (
                              <blockquote
                                key={eIdx}
                                className="space-y-0.5 border-l-2 border-paper-border/70 pl-3"
                              >
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="font-serif text-[14px] text-ink-secondary">
                                    {ex.h}
                                  </span>
                                  {ex.c && ex.c.length > 0 && (
                                    <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] text-ink-muted">
                                      {ex.c.map((t) => formatHistCitationTag(t, locale)).join(" · ")}
                                    </span>
                                  )}
                                </div>
                                {ex.hpp ? (
                                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                    <span className="font-ipa text-[12px] text-ink-secondary">
                                      {formatHistLexReading(ex.hpp, notation, nlFuzzy)}
                                    </span>
                                    {ex.r && (
                                      <span
                                        className="font-ipa text-[11px] text-ink-muted"
                                        title={l("原書注音", "原书注音", "Original romanization")}
                                      >
                                        （<span className="italic">{ex.r}</span>）
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  ex.r && (
                                    <div className="font-ipa text-[11px] italic text-ink-muted">
                                      {ex.r}
                                    </div>
                                  )
                                )}
                                {renderSubGloss(ex, sense.l, true)}
                              </blockquote>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );

                return (
                  <div
                    key={litKey}
                    className={
                      sIdx > 0
                        ? "border-t border-paper-border/50 pt-4 space-y-3"
                        : "space-y-3"
                    }
                  >
                    {/* Flush-left reading strip — matches MoeVerbatimSection & HakkaCertVerbatimSection */}
                    {(sense.hpp || sense.r) && (
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="self-center rounded bg-paper-warm px-1.5 py-0.5 text-[11px] font-medium leading-none text-ink-secondary">
                          {dialectLabel}
                        </span>
                        {sense.hpp ? (
                          <>
                            <span className="font-ipa text-[14px] text-ink">
                              {formatHistLexReading(sense.hpp, notation, nlFuzzy)}
                            </span>
                            {sense.r && (
                              <span className="font-ipa text-[12px] text-ink-muted">
                                （{l("原書", "原书", "orig.")}{" "}
                                <span className="italic">{sense.r}</span>）
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="font-ipa text-[14px] italic text-ink">{sense.r}</span>
                        )}
                        {sense.xr && sense.xr.length > 0 && (
                          <span
                            className="inline-flex flex-wrap items-center gap-1 rounded border border-paper-border bg-paper-warm/60 px-1.5 py-0.5 text-[11px] text-ink-muted"
                            title={l("原書交叉參引", "原书交叉参引", "Original 1926 book cross-reference")}
                          >
                            <span className="font-medium text-ink-secondary">
                              {l("原書參照", "原书参照", "Ref.")}
                            </span>
                            {sense.xr.map((x, xi) => {
                              const hasHan = /[\u3400-\u9fff\u{20000}-\u{2ffff}]/u.test(x);
                              return (
                                <span key={`${x}-${xi}`} className="inline-flex items-center">
                                  {xi > 0 && <span className="mr-1">·</span>}
                                  {hasHan ? (
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/word/${encodeURIComponent(x)}`)}
                                      className="font-serif underline decoration-paper-borderStrong underline-offset-2 hover:text-seal"
                                    >
                                      {x}
                                    </button>
                                  ) : (
                                    <span className="font-ipa italic">{x}</span>
                                  )}
                                </span>
                              );
                            })}
                          </span>
                        )}
                      </div>
                    )}

                    {showNum ? (
                      <div className="grid grid-cols-[24px_1fr] gap-2">
                        <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                          {sIdx + 1}.
                        </span>
                        {body}
                      </div>
                    ) : (
                      body
                    )}
                  </div>
                );
              })}
            </div>
          </DictSourceBlock>
        );
  };

  const extraTitles = extraBlocks
    .map((b) => {
      const m = HIST_LEX_SOURCE_META[b.src];
      return locale === "en" ? m.shortEn : locale === "zh-Hans" ? m.shortZhHans : m.shortZhHant;
    })
    .join(" · ");
  const extraSenseCount = extraBlocks.reduce((sum, b) => sum + b.senses.length, 0);
  const extraExCount = extraBlocks.reduce(
    (sum, b) => sum + b.senses.reduce((s, sense) => s + (sense.ex?.length ?? 0), 0),
    0,
  );

  return (
    <>
      {renderSourceBlock(primaryBlock, 0, separated, true)}

      {extraBlocks.length > 0 &&
        (collapseExtra ? (
          <details
            key={`${entry.title}-extra-hist`}
            className="group border-t border-paper-border/60 pt-3"
          >
            <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 text-xs text-ink-secondary hover:text-seal">
              <span className="font-medium">
                {l(
                  `其他歷史辭書：${extraTitles}`,
                  `其他历史辞书：${extraTitles}`,
                  `More historical dictionaries: ${extraTitles}`,
                )}
                <span className="ml-2 font-normal text-ink-muted">
                  ·{" "}
                  {l(
                    `${extraSenseCount} 義`,
                    `${extraSenseCount} 义`,
                    `${extraSenseCount} ${extraSenseCount === 1 ? "sense" : "senses"}`,
                  )}
                  {extraExCount > 0 &&
                    ` · ${l(`${extraExCount} 例`, `${extraExCount} 例`, `${extraExCount} ex.`)}`}
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-ink-muted group-open:hidden">
                {l("展開 ▸", "展开 ▸", "Expand ▸")}
              </span>
              <span className="hidden shrink-0 text-[11px] text-ink-muted group-open:inline">
                {l("收合 ▾", "收起 ▾", "Collapse ▾")}
              </span>
            </summary>
            <div className="mt-3 space-y-5">
              {extraBlocks.map((block, i) => renderSourceBlock(block, i + 1, i > 0, false))}
            </div>
          </details>
        ) : (
          extraBlocks.map((block, i) => renderSourceBlock(block, i + 1, true, false))
        ))}
    </>
  );
}
