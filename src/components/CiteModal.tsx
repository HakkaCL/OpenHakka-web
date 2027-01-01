import { useEffect, useState } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import {
  buildEntryCitations,
  CITATION_FORMATS,
  type CitationFormat,
  type EntryCitationOpts,
} from "../engine/citation";
import { useAnnounce } from "../engine/a11y";
import { copyToClipboard } from "../engine/clipboard";
import { useI18n } from "../i18n/messages";
import { btnClass, iconBtnClass, underlineTabClass } from "./ui/controls";

interface Props {
  open: boolean;
  onClose: () => void;
  citationOpts: EntryCitationOpts;
}

const FORMAT_LABELS: Record<CitationFormat, string> = {
  apa: "APA",
  mla: "MLA",
  lsa: "LSA",
  gbt7714: "GB/T 7714",
  bibtex: "BibTeX",
};

export function CiteModal({ open, onClose, citationOpts }: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [format, setFormat] = useState<CitationFormat>("apa");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);

  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setCopiedId(null);
      setFailedId(null);
    }
  }, [open]);

  if (!open) return null;

  const items = buildEntryCitations(citationOpts, format);
  const primaryItem = items.find((it) => it.id === citationOpts.key);
  const sourceItems = items.filter((it) => it.id !== citationOpts.key);
  const showCompleteBundle = Boolean(primaryItem) && sourceItems.length > 0;
  const completeBundleItems = primaryItem ? [...sourceItems, primaryItem] : items;
  const copyAllText = (showCompleteBundle ? completeBundleItems : items)
    .map((it) => it.text)
    .join("\n\n");

  const formatHint: Record<CitationFormat, string> = {
    apa: l("APA 第 7 版（心理學與社會科學常用）", "APA 第 7 版（心理学与社会科学常用）", "APA 7th edition"),
    mla: l("MLA 第 9 版（美國現代語言學會，人文文學常用）", "MLA 第 9 版（美国现代语言学会，人文文学常用）", "MLA 9th edition (Modern Language Association)"),
    lsa: l(
      "LSA 統一體例（美國語言學會 Unified Style Sheet for Linguistics）",
      "LSA 统一体例（美国语言学会 Unified Style Sheet for Linguistics）",
      "LSA Unified Style Sheet for Linguistics",
    ),
    gbt7714: l(
      "GB/T 7714—2015（中國國家標準參考文獻格式）",
      "GB/T 7714—2015（中国国家标准参考文献格式）",
      "GB/T 7714—2015 (Chinese national bibliography standard)",
    ),
    bibtex: l(
      "BibTeX（LaTeX、Zotero、JabRef 等；urldate 以 BibLaTeX 為準）",
      "BibTeX（LaTeX、Zotero、JabRef 等；urldate 以 BibLaTeX 为准）",
      "BibTeX (LaTeX, Zotero, JabRef, etc.; urldate is read by BibLaTeX)",
    ),
  };

  const handleCopy = async (id: string, text: string) => {
    setFailedId(null);
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      announce(t.copied);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 2200);
    } else {
      setFailedId(id);
      announce(t.copyFailed);
      window.setTimeout(() => {
        setFailedId((cur) => (cur === id ? null : cur));
      }, 3200);
    }
  };

  const renderCitationCard = (card: {
    id: string;
    label: string;
    license: string;
    text: string;
    copyLabel?: string;
  }) => {
    const isCopied = copiedId === card.id;
    const isFailed = failedId === card.id;
    return (
      <div
        key={`${format}-${card.id}`}
        className="min-w-0 space-y-2 rounded-lg border border-paper-border bg-paper p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-medium text-ink">{card.label}</span>
            <span className="font-mono text-[11px] text-ink-muted">{card.license}</span>
          </div>
          <div className="flex items-center gap-2">
            {isFailed && (
              <span role="alert" className="text-[11px] text-seal">
                {t.copyFailed}
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleCopy(card.id, card.text)}
              className={btnClass("subtle", "sm")}
            >
              {isCopied ? (
                <Check className="h-3.5 w-3.5 text-malachite" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {isCopied
                ? t.copied
                : (card.copyLabel ?? l("複製", "复制", "Copy"))}
            </button>
          </div>
        </div>
        {format === "bibtex" ? (
          <pre className="min-w-0 overflow-x-auto whitespace-pre-wrap break-words rounded bg-paper-warm/80 p-2.5 font-mono text-[11.5px] leading-relaxed text-ink select-all [overflow-wrap:anywhere]">
            <code>{card.text}</code>
          </pre>
        ) : (
          <p className="min-w-0 break-words rounded bg-paper-warm/80 p-2.5 text-[13px] leading-relaxed text-ink select-all [overflow-wrap:anywhere]">
            {card.text}
          </p>
        )}
      </div>
    );
  };

  const handleDownloadBib = () => {
    const bibText = buildEntryCitations(citationOpts, "bibtex")
      .map((it) => it.text)
      .join("\n\n");
    const blob = new Blob([bibText + "\n"], { type: "application/x-bibtex;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${citationOpts.key}.bib`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cite-modal-title"
        className="flex max-h-[86vh] w-full max-w-[680px] flex-col overflow-hidden rounded-xl border border-paper-borderStrong bg-paper-elevated shadow-card"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-paper-border px-5 py-4">
          <div className="min-w-0">
            <h2
              id="cite-modal-title"
              className="break-words font-serif text-lg font-semibold text-ink [overflow-wrap:anywhere]"
            >
              {l(`引用「${citationOpts.title}」`, `引用「${citationOpts.title}」`, `Cite “${citationOpts.title}”`)}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {l(
                `依本條目實際收錄來源動態生成（共 ${items.length} 條）`,
                `依本条目实际收录来源动态生成（共 ${items.length} 条）`,
                `Dynamically generated from the sources shown on this entry (${items.length} ${items.length === 1 ? "item" : "items"})`,
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={l("關閉", "关闭", "Close")}
            className={iconBtnClass("md")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format tabs */}
        <div className="border-b border-paper-border px-5">
          <div
            role="tablist"
            aria-label={l("引用格式", "引用格式", "Citation format")}
            className="flex items-center gap-4 overflow-x-auto"
          >
            {CITATION_FORMATS.map((fmt) => {
              const active = format === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFormat(fmt)}
                  className={underlineTabClass(active, "bar", active)}
                >
                  {FORMAT_LABELS[fmt]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-5 py-4">
          <p className="text-xs text-ink-muted">{formatHint[format]}</p>

          <div className="space-y-3">
            {showCompleteBundle &&
              primaryItem &&
              renderCitationCard({
                id: "__bundle__",
                label: l(
                  "完整引用包（先列來源，再列 OpenHakka 網站）",
                  "完整引用包（先列来源，再列 OpenHakka 网站）",
                  "Complete citation bundle (sources first, OpenHakka website last)",
                ),
                license: l("各來源分別適用其許可", "各来源分别适用其许可", "Each source retains its own license"),
                text: copyAllText,
                copyLabel: l("複製完整引用", "复制完整引用", "Copy complete citation"),
              })}
            {showCompleteBundle && (
              <p className="text-xs text-ink-muted">
                {l(
                  "下方仍可按來源單獨複製；要完整標明內容來源，請使用上方完整引用包或頁尾的「複製全部」。",
                  "下方仍可按来源单独复制；要完整标明内容来源，请使用上方完整引用包或页尾的「复制全部」。",
                  "Individual sources remain available below. To preserve complete attribution, use the bundle above or “Copy all” at the bottom.",
                )}
              </p>
            )}
            {(showCompleteBundle ? sourceItems : items).map((item) => {
              const label =
                locale === "en"
                  ? item.labelEn
                  : locale === "zh-Hans"
                    ? item.labelZhHans
                    : item.labelZhHant;
              return renderCitationCard({
                id: item.id,
                label,
                license: item.license,
                text: item.text,
              });
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper-border bg-paper px-5 py-3">
          <div className="flex items-center gap-2">
            {format === "bibtex" && (
              <button
                type="button"
                onClick={handleDownloadBib}
                className={btnClass("secondary", "md")}
              >
                <Download className="h-3.5 w-3.5" />
                {l("下載 .bib", "下载 .bib", "Download .bib")}
              </button>
            )}
            {failedId === "__all__" && (
              <span role="alert" className="text-[11px] text-seal">
                {t.copyFailed}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={btnClass("subtle", "md")}
            >
              {l("關閉", "关闭", "Close")}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy("__all__", copyAllText)}
              className={btnClass("primary", "md")}
            >
              {copiedId === "__all__" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedId === "__all__"
                ? t.copied
                : items.length > 1
                  ? l(`複製全部（${items.length} 條）`, `复制全部（${items.length} 条）`, `Copy all (${items.length})`)
                  : l("複製引用", "复制引用", "Copy citation")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
