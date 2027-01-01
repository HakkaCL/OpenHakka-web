import { useEffect, useRef, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { buildEntryCitations, type EntryCitationOpts } from "../engine/citation";
import { useAnnounce } from "../engine/a11y";
import { copyToClipboard } from "../engine/clipboard";
import {
  getSourceMetadata,
  isOwnSource,
  uniqueSources,
  type SourceInfoSelection,
} from "../engine/sourceRegistry";
import { useI18n } from "../i18n/messages";
import { btnClass, iconBtnClass } from "./ui/controls";

interface Props {
  selection: SourceInfoSelection | null;
  onClose: () => void;
  /** Omit when the surrounding view has no citation dialog. */
  onOpenCite?: () => void;
  /** Entry citation data; when provided, the modal can copy the entry's BibTeX. */
  citationOpts?: EntryCitationOpts;
}

export function SourceInfoModal({ selection, onClose, onOpenCite, citationOpts }: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [bibtexCopyState, setBibtexCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    setBibtexCopyState("idle");
    if (!selection) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [selection]);

  if (!selection) return null;

  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;
  const sources = uniqueSources(selection.sources);
  const copyBibtex = async () => {
    if (!citationOpts) return;
    const bibtex = buildEntryCitations(citationOpts, "bibtex")
      .map((item) => item.text)
      .join("\n\n");
    const ok = await copyToClipboard(`${bibtex}\n`);
    setBibtexCopyState(ok ? "copied" : "failed");
    announce(ok ? t.copied : t.copyFailed);
    window.setTimeout(() => setBibtexCopyState("idle"), ok ? 2200 : 3200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-info-title"
        className="flex max-h-[86vh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-paper-borderStrong bg-paper-elevated shadow-card"
      >
        <div className="flex items-start justify-between gap-4 border-b border-paper-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="source-info-title" className="font-serif text-lg font-semibold text-ink">
              {l("來源說明", "来源说明", "Source details")}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{selection.context}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={l("關閉", "关闭", "Close")}
            className={iconBtnClass("md")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {sources.map((sourceId) => {
            const source = getSourceMetadata(sourceId);
            const own = isOwnSource(sourceId);
            return (
              <section
                key={sourceId}
                className="rounded-lg border border-paper-border bg-paper p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold leading-snug text-ink">{source.title}</h3>
                  <span className="shrink-0 rounded border border-paper-border px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-muted">
                    {own
                      ? l("OpenHakka／HakkaCL 自有", "OpenHakka／HakkaCL 自有", "OpenHakka / HakkaCL")
                      : l("第三方來源", "第三方来源", "Third-party source")}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{source.author}</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="text-ink-muted">{l("版本", "版本", "Version")}</dt>
                  <dd className="break-words text-ink-secondary">{source.version}</dd>
                  <dt className="text-ink-muted">{l("許可", "许可", "License")}</dt>
                  <dd>
                    <a
                      href={source.licenseUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-seal underline decoration-paper-borderStrong underline-offset-4 hover:decoration-seal"
                    >
                      {source.license} ↗
                    </a>
                  </dd>
                </dl>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block break-all text-xs text-ink-secondary underline decoration-paper-borderStrong underline-offset-4 hover:text-seal hover:decoration-seal"
                >
                  {source.url} ↗
                </a>
                {source.note && (
                  <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{source.note}</p>
                )}
              </section>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-paper-border bg-paper px-5 py-3">
          {citationOpts && (
            <button
              type="button"
              onClick={() => void copyBibtex()}
              title={l(
                "複製本條目的完整 BibTeX（含來源）",
                "复制本条目的完整 BibTeX（含来源）",
                "Copy this entry's complete BibTeX (including sources)",
              )}
              className={btnClass("subtle", "md")}
            >
              {bibtexCopyState === "copied" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {bibtexCopyState === "copied"
                ? t.copied
                : bibtexCopyState === "failed"
                  ? t.copyFailed
                  : l("複製 BibTeX", "复制 BibTeX", "Copy BibTeX")}
            </button>
          )}
          {onOpenCite && (
            <button type="button" onClick={onOpenCite} className={btnClass("subtle", "md")}>
              {l("查看完整引用", "查看完整引用", "View full citation")}
            </button>
          )}
          <button type="button" onClick={onClose} className={btnClass("primary", "md")}>
            {l("關閉", "关闭", "Close")}
          </button>
        </div>
      </div>
    </div>
  );
}
