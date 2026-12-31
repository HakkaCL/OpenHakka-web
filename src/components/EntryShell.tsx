import type { ReactNode } from "react";
import { Bookmark, BookMarked, Check, Copy, ExternalLink, Flag, Type } from "lucide-react";
import type { DialectMeta, Locale, NotationMode } from "../types";
import { formatDialectName, formatShortDialectTag } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { selectMacroDialectChips } from "../engine/entryHelpers";
import { formatHppSequence } from "../engine/phonology";
import { NotationPills } from "./NotationPills";

export interface EntryTocItem {
  id: string;
  label: string;
}

export interface EntryLayoutProps {
  tocItems: EntryTocItem[];
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onSendToAnnotator?: () => void;
  imeHref?: string;
  onCopyBibtex: () => void;
  copiedBibtex: boolean;
  copyBibtexFailed?: boolean;
  reportLabel: string;
  onReport: () => void;
  externalLinks?: ReactNode;
  mobileFooter?: ReactNode;
  children: ReactNode;
}

/**
 * Unified OED-style 2-column entry shell shared by WordDetailPage and CharDetailPage
 * so switching between word and component-character tabs has zero layout shift.
 */
export function EntryLayout(props: EntryLayoutProps) {
  const { t } = useI18n();

  return (
    <div className="min-h-[calc(100vh-150px)] bg-paper-elevated">
      <article className="mx-auto grid max-w-[1140px] items-start gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[210px_1fr]">
        {/* Unified OED-style Left Rail */}
        <aside className="hidden lg:block lg:sticky lg:top-[164px] lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto self-start space-y-6">
          {props.tocItems.length > 0 && (
            <div>
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-seal">
                {t.tocLabel}
              </div>
              <nav className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
                {props.tocItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="transition-colors hover:text-ink"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>
          )}

          <div className="flex flex-col gap-2.5 border-t border-paper-border pt-5 text-xs text-ink-secondary">
            <button
              type="button"
              onClick={props.onToggleBookmark}
              className={`inline-flex items-center gap-2 text-left transition-colors ${
                props.isBookmarked ? "font-medium text-seal" : "hover:text-ink"
              }`}
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${
                  props.isBookmarked ? "fill-current text-seal" : "text-ink-muted"
                }`}
              />
              {props.isBookmarked ? t.savedBookmark : t.saveBookmark}
            </button>

            {props.onSendToAnnotator && (
              <button
                type="button"
                onClick={props.onSendToAnnotator}
                className="inline-flex items-center gap-2 text-left transition-colors hover:text-ink"
              >
                <Type className="h-3.5 w-3.5 text-ink-muted" />
                {t.openInAnnotator}
              </button>
            )}

            {props.imeHref && (
              <a
                href={props.imeHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 transition-colors hover:text-ink"
              >
                <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                {t.tryInIme}
              </a>
            )}

            <button
              type="button"
              onClick={props.onCopyBibtex}
              className="inline-flex items-center gap-2 text-left transition-colors hover:text-ink"
            >
              {props.copiedBibtex ? (
                <Check className="h-3.5 w-3.5 text-malachite" />
              ) : (
                <BookMarked className="h-3.5 w-3.5 text-ink-muted" />
              )}
              {props.copiedBibtex ? t.copied : t.copyBibtex}
            </button>
            {props.copyBibtexFailed && (
              <span role="alert" className="text-[11px] text-seal">
                {t.copyFailed}
              </span>
            )}

            <button
              type="button"
              onClick={props.onReport}
              className="inline-flex items-center gap-2 text-left text-seal transition-colors hover:text-seal-hover"
            >
              <Flag className="h-3.5 w-3.5" />
              {props.reportLabel}
            </button>
          </div>

          {props.externalLinks && (
            <div className="border-t border-paper-border pt-5">{props.externalLinks}</div>
          )}
        </aside>

        {/* Right Editorial Reading Column */}
        <div className="max-w-[760px] min-w-0 space-y-10">{props.children}</div>
      </article>

      {props.mobileFooter && (
        <div className="mx-auto max-w-[1140px] px-4 pb-10 sm:px-6 lg:hidden">
          {props.mobileFooter}
        </div>
      )}
    </div>
  );
}

export interface MastheadReadingItem {
  raw: string;
  display: string;
}

export interface MastheadDialectChip {
  meta: DialectMeta;
  hpps: string[];
}

export interface EntryMastheadProps {
  headword: string;
  size: "word" | "char";
  metaInline?: ReactNode;
  activeDialectLabel: string;
  readings: MastheadReadingItem[];
  interactiveReadings?: boolean;
  selectedReading?: string | null;
  onSelectReading?: (raw: string | null) => void;
  primaryHppSubtitle?: string;
  notation: NotationMode;
  setNotation: (mode: NotationMode) => void;
  onCopyPron: () => void;
  copiedPron: boolean;
  copyPronFailed?: boolean;
  dialectChips: MastheadDialectChip[];
  hideDialectStrip?: boolean;
  activeDialect: string;
  onSelectDialect: (slug: string) => void;
  nlFuzzy: boolean;
  locale: Locale;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onSendToAnnotator?: () => void;
  imeHref?: string;
  onCopyBibtex: () => void;
  copiedBibtex: boolean;
  copyBibtexFailed?: boolean;
  reportLabel: string;
  onReport: () => void;
}

export function EntryMasthead(props: EntryMastheadProps) {
  const { t } = useI18n();
  const canToggleReadings = Boolean(
    props.interactiveReadings && props.readings.length > 1 && props.onSelectReading,
  );
  const clearFilterLabel =
    props.locale === "en" ? "Clear filter" : props.locale === "zh-Hans" ? "清除筛选" : "清除篩選";
  const filterTitle =
    props.locale === "en"
      ? "Filter senses, compounds, and map by this reading"
      : props.locale === "zh-Hans"
        ? "按此读音联动筛选释义、组词与地图"
        : "按此讀音聯動篩選釋義、組詞與地圖";

  return (
    <header className="border-b border-paper-border pb-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <h1
          className={`select-all font-serif font-semibold leading-none tracking-tight text-ink ${
            props.size === "char"
              ? "text-[52px] sm:text-[64px]"
              : "text-[46px] sm:text-[56px]"
          }`}
        >
          {props.headword}
        </h1>
        {props.metaInline}
      </div>

      {/* Active reading(s) + single unified NotationPills */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted">{props.activeDialectLabel}</span>
          <span className="inline-flex flex-wrap items-baseline gap-1 text-[22px] leading-none">
            <span className="text-ink-muted">[</span>
            {props.readings.length > 0 ? (
              props.readings.map((r, idx) => {
                const isSelected = props.selectedReading === r.raw;
                return (
                  <span key={`${r.raw}-${idx}`} className="inline-flex items-baseline">
                    {idx > 0 && (
                      <span className="px-1 text-base text-ink-muted">/</span>
                    )}
                    {canToggleReadings ? (
                      <button
                        type="button"
                        onClick={() => props.onSelectReading!(isSelected ? null : r.raw)}
                        title={filterTitle}
                        className={`rounded px-1 font-ipa font-semibold text-seal transition-colors ${
                          isSelected
                            ? "bg-seal-soft underline decoration-2 underline-offset-4"
                            : "hover:bg-paper-warm"
                        }`}
                      >
                        {r.display}
                      </button>
                    ) : (
                      <span className="font-ipa font-semibold text-seal">{r.display}</span>
                    )}
                  </span>
                );
              })
            ) : (
              <span className="text-sm text-ink-muted">—</span>
            )}
            <span className="text-ink-muted">]</span>
          </span>

          {props.readings.length > 0 && (
            <button
              type="button"
              onClick={props.onCopyPron}
              className="inline-flex min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-full p-2 -m-1 text-ink-muted transition-colors hover:bg-paper-warm hover:text-ink"
              aria-label={t.copyPronAria}
              title={t.copyPronAria}
            >
              {props.copiedPron ? (
                <Check className="h-3.5 w-3.5 text-malachite" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {props.copyPronFailed && (
            <span className="text-[11px] text-seal">{t.copyFailed}</span>
          )}

          {props.notation !== "hpp" && props.primaryHppSubtitle && (
            <span className="font-mono text-xs text-ink-muted">{props.primaryHppSubtitle}</span>
          )}

          {props.selectedReading && props.onSelectReading && (
            <button
              type="button"
              onClick={() => props.onSelectReading!(null)}
              className="text-xs text-ink-muted underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
            >
              {clearFilterLabel}
            </button>
          )}
        </div>

        <NotationPills notation={props.notation} setNotation={props.setNotation} />
      </div>

      {/* Single-line macro-hub dialect quick-glance strip (auto-hidden when #dialects is adjacent) */}
      {!props.hideDialectStrip && props.dialectChips.length > 0 && (() => {
        const { visible, total, hasMore } = selectMacroDialectChips(
          props.dialectChips,
          props.activeDialect,
          5,
        );
        const allLabel =
          props.locale === "en" ? `All ${total} ↓` : `全部 ${total} 腔 ↓`;
        return (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-paper-border/60 pt-3">
            {visible.map(({ meta, hpps }) => {
              const active = meta.slug === props.activeDialect;
              const shortLabel = formatShortDialectTag(meta.slug, meta.nameEn, props.locale);
              const formattedAll = hpps.map((h) =>
                formatHppSequence(h, props.notation, meta.slug, {
                  nlFuzzy: props.nlFuzzy,
                  toneValues: meta.toneValues,
                }),
              );
              const maxShow = props.size === "char" ? 2 : 1;
              const shown = formattedAll.slice(0, maxShow);
              const extra = Math.max(0, formattedAll.length - shown.length);
              return (
                <button
                  key={meta.slug}
                  type="button"
                  onClick={() => props.onSelectDialect(meta.slug)}
                  title={`${formatDialectName(meta, props.locale)} · ${formattedAll.join(" / ")}`}
                  className="inline-flex items-center gap-1.5 text-left transition-opacity hover:opacity-80"
                >
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-medium leading-none ${
                      active ? "bg-seal text-seal-on" : "bg-paper-warm text-ink-secondary"
                    }`}
                  >
                    {shortLabel}
                  </span>
                  <span
                    className={`font-ipa text-[14px] ${
                      active ? "font-semibold text-seal" : "text-ink"
                    }`}
                  >
                    {shown.join("/")}
                    {extra > 0 && (
                      <span className="ml-0.5 font-mono text-[11px] font-normal text-ink-muted">
                        +{extra}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            {hasMore && (
              <a
                href="#dialects"
                className="whitespace-nowrap text-[11px] text-ink-muted transition-colors hover:text-seal"
              >
                {allLabel}
              </a>
            )}
          </div>
        );
      })()}

      {/* Mobile-only entry actions */}
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-secondary lg:hidden">
        <button
          type="button"
          onClick={props.onToggleBookmark}
          className={`inline-flex min-h-[44px] items-center gap-1 ${
            props.isBookmarked ? "font-medium text-seal" : "hover:text-ink"
          }`}
        >
          <Bookmark className={`h-3.5 w-3.5 ${props.isBookmarked ? "fill-current" : ""}`} />
          {props.isBookmarked ? t.savedBookmark : t.saveBookmark}
        </button>
        {props.onSendToAnnotator && (
          <button
            type="button"
            onClick={props.onSendToAnnotator}
            className="inline-flex min-h-[44px] items-center gap-1 hover:text-ink"
          >
            <Type className="h-3.5 w-3.5" />
            {t.openInAnnotator}
          </button>
        )}
        {props.imeHref && (
          <a
            href={props.imeHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1 hover:text-ink"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t.tryInIme}
          </a>
        )}
        <button
          type="button"
          onClick={props.onCopyBibtex}
          className="inline-flex min-h-[44px] items-center gap-1 hover:text-ink"
        >
          <BookMarked className="h-3.5 w-3.5" />
          {props.copiedBibtex ? t.copied : t.copyBibtex}
        </button>
        {props.copyBibtexFailed && (
          <span role="alert" className="inline-flex min-h-[44px] items-center text-[11px] text-seal">
            {t.copyFailed}
          </span>
        )}
        <button
          type="button"
          onClick={props.onReport}
          className="inline-flex min-h-[44px] items-center gap-1 text-seal"
        >
          <Flag className="h-3.5 w-3.5" />
          {props.reportLabel}
        </button>
      </div>
    </header>
  );
}
