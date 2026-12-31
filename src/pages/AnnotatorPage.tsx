import { type ChangeEvent, type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { BookDown, Check, Copy, FileCode, Printer, Subtitles, Upload } from "lucide-react";
import type { AnnotatorLexicon, Manifest, NotationMode } from "../types";
import { useAnnounce, useDialogFocus } from "../engine/a11y";
import { copyToClipboard } from "../engine/clipboard";
import { loadAnnotatorLexicon } from "../engine/dataLoader";
import { type AnnotatedChar, annotateText } from "../engine/annotator";
import { formatHppSyllable, hasActiveSandhi } from "../engine/phonology";
import {
  loadAnnotatorDraft,
  loadAnnotatorOverrides,
  saveAnnotatorDraft,
  saveAnnotatorOverrides,
} from "../engine/userStorage";
import { formatDialectName } from "../i18n/dialectName";
import {
  buildEpub3Bytes,
  exportAnnotatedSrt,
  exportInlinePlain,
  exportStandaloneHtml,
  parseSrt,
} from "../engine/exporters";
import { useI18n } from "../i18n/messages";
import { NotationPills } from "../components/NotationPills";

const SAMPLES = [
  {
    labelHant: "日常問候",
    labelHans: "日常问候",
    labelEn: "Greeting",
    text: "𠊎係客家人，今日食飯唔曾？\n下晝落水，轉屋下記得帶遮。\n昨暗晡發夢見着阿婆，醒來心肝當歡喜。",
  },
  {
    labelHant: "客家山歌",
    labelHans: "客家山歌",
    labelEn: "Folk song",
    text: "月光光，秀才郎，\n騎白馬，過蓮塘。\n蓮塘背，種韭菜，\n韭菜花，結親家。",
  },
  {
    labelHant: "現代書面",
    labelHans: "现代书面",
    labelEn: "Modern prose",
    text: "其實今日社會發展當快，大家開會討論人工智能模型。\n𠊎兜希望用開放詞典同輸入法，分後生人學客家話。",
  },
];

interface Props {
  manifest: Manifest;
  activeDialect: string;
  setActiveDialect: (slug: string) => void;
  notation: NotationMode;
  setNotation: (mode: NotationMode) => void;
  nlFuzzy: boolean;
  initialText: string;
  navigate: (path: string) => void;
}

const IS_HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{323af}]/u;

function downloadBlob(data: BlobPart, filename: string, mime: string) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AnnotatorPage(props: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const defaultDocTitle =
    locale === "en" ? "Annotated Hakka Text" : locale === "zh-Hans" ? "客家话注音文稿" : "客家話注音文稿";
  const [text, setText] = useState(() => {
    if (props.initialText) return props.initialText;
    const saved = loadAnnotatorDraft();
    return saved?.text || SAMPLES[0].text;
  });
  const [docTitle, setDocTitle] = useState(() => loadAnnotatorDraft()?.docTitle ?? "");
  const [activeSample, setActiveSample] = useState<string>(() => {
    if (props.initialText) return "";
    const saved = loadAnnotatorDraft();
    if (saved?.text && saved.text !== SAMPLES[0].text) return "";
    return SAMPLES[0].labelHant;
  });
  const [lexicon, setLexicon] = useState<AnnotatorLexicon | null>(null);
  const [lexiconError, setLexiconError] = useState(false);
  const [lexiconReloadSeq, setLexiconReloadSeq] = useState(0);
  const [useSandhi, setUseSandhi] = useState(false);
  const [showMarks, setShowMarks] = useState(true);
  const [fontSize, setFontSize] = useState(21);
  const [globalOverrides, setGlobalOverrides] = useState<Record<string, string>>(() =>
    loadAnnotatorOverrides(props.activeDialect),
  );
  const [indexOverrides, setIndexOverrides] = useState<Record<number, string>>({});
  const [selectedToken, setSelectedToken] = useState<AnnotatedChar | null>(null);
  const [customPronInput, setCustomPronInput] = useState("");
  const [copiedInline, setCopiedInline] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedKind, setExportedKind] = useState<"html" | "srt" | "epub" | null>(null);
  const [pendingLargeFile, setPendingLargeFile] = useState<{
    content: string;
    len: number;
    isSrt: boolean;
  } | null>(null);
  const [focusedTokPos, setFocusedTokPos] = useState(0);
  const [isSrtMode, setIsSrtMode] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useDialogFocus(Boolean(selectedToken), modalRef, () => setSelectedToken(null));

  useEffect(() => {
    if (props.initialText) {
      setText(props.initialText);
      setActiveSample("");
    }
  }, [props.initialText]);

  useEffect(() => {
    saveAnnotatorDraft({ text, docTitle });
  }, [text, docTitle]);

  useEffect(() => {
    let alive = true;
    setLexicon(null);
    setLexiconError(false);
    setIndexOverrides({});
    setSelectedToken(null);
    setGlobalOverrides(loadAnnotatorOverrides(props.activeDialect));
    loadAnnotatorLexicon(props.activeDialect)
      .then((lex) => {
        if (alive) setLexicon(lex);
      })
      .catch(() => {
        if (alive) setLexiconError(true);
      });
    return () => {
      alive = false;
    };
  }, [props.activeDialect, lexiconReloadSeq]);

  const activeMeta = props.manifest.dialects.find((d) => d.slug === props.activeDialect);

  const tokens = useMemo(() => {
    if (!lexicon) return [];
    return annotateText(text, lexicon, {
      nlFuzzy: props.nlFuzzy,
      sandhi: useSandhi,
      globalOverrides,
      indexOverrides,
    });
  }, [text, lexicon, props.nlFuzzy, useSandhi, globalOverrides, indexOverrides]);

  const srtCues = useMemo(() => parseSrt(text), [text]);
  const looksLikeSrt = isSrtMode || srtCues.length > 0;

  const formatPron = (hpp: string | null, explicitToneValue?: string) => {
    if (!hpp) return "";
    return formatHppSyllable(
      hpp,
      props.notation,
      props.activeDialect,
      props.nlFuzzy,
      activeMeta?.toneValues,
      explicitToneValue,
    );
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".txt") && !lower.endsWith(".srt") && !lower.endsWith(".md")) {
      setFileError(
        locale === "en"
          ? "Unsupported file type. Please choose a .txt, .srt, or .md file."
          : locale === "zh-Hans"
            ? "不支持的文件格式，请选择 .txt、.srt 或 .md 文件。"
            : "不支援的檔案格式，請選擇 .txt、.srt 或 .md 檔案。",
      );
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFileError(
        locale === "en"
          ? "File exceeds 2 MB. Please split it into smaller passages before annotating."
          : locale === "zh-Hans"
            ? "文件超过 2 MB，请分段载入以免浏览器卡顿。"
            : "檔案超過 2 MB，請分段載入以免瀏覽器卡頓。",
      );
      return;
    }
    file
      .text()
      .then((content) => {
        if (content.includes("\u0000")) {
          setFileError(
            locale === "en"
              ? "This file appears to be binary rather than plain text."
              : locale === "zh-Hans"
                ? "检测到二进制内容，请选择纯文本文件。"
                : "偵測到二進位內容，請選擇純文字檔案。",
          );
          return;
        }
        const len = Array.from(content).length;
        if (len > 50_000) {
          setPendingLargeFile({ content, len, isSrt: lower.endsWith(".srt") });
          return;
        }
        setText(content);
        setActiveSample("");
        setIsSrtMode(lower.endsWith(".srt"));
        setIndexOverrides({});
        setPendingLargeFile(null);
      })
      .catch(() => {
        setFileError(
          locale === "en"
            ? "Could not read this file. Please try again or paste text directly."
            : locale === "zh-Hans"
              ? "读取文件失败，请重试或直接粘贴正文。"
              : "讀取檔案失敗，請重試或直接貼上正文。",
        );
      });
  };

  const applyOne = (tok: AnnotatedChar, reading: string) => {
    setIndexOverrides((prev) => ({ ...prev, [tok.idx]: reading }));
    setSelectedToken(null);
    setCustomPronInput("");
  };

  const applyAll = (tok: AnnotatedChar, reading: string) => {
    setGlobalOverrides((prev) => {
      const next = { ...prev, [tok.char]: reading };
      saveAnnotatorOverrides(props.activeDialect, next);
      return next;
    });
    setIndexOverrides((prev) => {
      const next = { ...prev };
      delete next[tok.idx];
      return next;
    });
    setSelectedToken(null);
    setCustomPronInput("");
  };

  const revertTokenOverride = (tok: AnnotatedChar) => {
    setIndexOverrides((prev) => {
      const next = { ...prev };
      delete next[tok.idx];
      return next;
    });
    setGlobalOverrides((prev) => {
      if (!(tok.char in prev)) return prev;
      const next = { ...prev };
      delete next[tok.char];
      saveAnnotatorOverrides(props.activeDialect, next);
      return next;
    });
    setSelectedToken(null);
    setCustomPronInput("");
  };

  const resetOverrides = () => {
    setGlobalOverrides({});
    setIndexOverrides({});
    saveAnnotatorOverrides(props.activeDialect, {});
  };

  const effectiveTitle = docTitle.trim() || defaultDocTitle;
  const activeDialectLabel = activeMeta ? formatDialectName(activeMeta, locale) : props.activeDialect;
  const customOverrideCount = Object.keys(globalOverrides).length;

  const handleCopyInline = async () => {
    const out = exportInlinePlain(tokens, props.notation, props.activeDialect, props.nlFuzzy, activeMeta?.toneValues);
    const ok = await copyToClipboard(out);
    if (ok) {
      setCopyError(false);
      setCopiedInline(true);
      announce(t.copied);
      window.setTimeout(() => setCopiedInline(false), 1600);
    } else {
      setCopiedInline(false);
      setCopyError(true);
      announce(t.copyFailed);
      window.setTimeout(() => setCopyError(false), 3000);
    }
  };

  const markExportOk = (kind: "html" | "srt" | "epub", label: string) => {
    setExportError(null);
    setExportedKind(kind);
    announce(label);
    window.setTimeout(() => {
      setExportedKind((cur) => (cur === kind ? null : cur));
    }, 2000);
  };

  const handleDownloadHtml = () => {
    try {
      const html = exportStandaloneHtml(
        effectiveTitle,
        activeDialectLabel,
        tokens,
        props.notation,
        props.activeDialect,
        props.nlFuzzy,
        activeMeta?.toneValues,
        locale,
      );
      downloadBlob(html, `hakka-ruby-${props.activeDialect}.html`, "text/html;charset=utf-8");
      markExportOk(
        "html",
        locale === "en" ? "HTML downloaded" : locale === "zh-Hans" ? "HTML 已导出" : "HTML 已匯出",
      );
    } catch {
      setExportError(
        locale === "en"
          ? "Failed to export HTML. Please try again."
          : locale === "zh-Hans"
            ? "HTML 导出失败，请重试。"
            : "HTML 匯出失敗，請重試。",
      );
    }
  };

  const handleDownloadSrt = () => {
    if (!lexicon) return;
    try {
      const cues = parseSrt(text);
      const out = exportAnnotatedSrt(
        cues,
        (line, lineOffset) => {
          const lineLen = Array.from(line).length;
          const localIndexOverrides: Record<number, string> = {};
          for (const [kStr, v] of Object.entries(indexOverrides)) {
            const k = Number(kStr);
            if (k >= lineOffset && k < lineOffset + lineLen) {
              localIndexOverrides[k - lineOffset] = v;
            }
          }
          return annotateText(line, lexicon, {
            nlFuzzy: props.nlFuzzy,
            sandhi: useSandhi,
            globalOverrides,
            indexOverrides: localIndexOverrides,
          });
        },
        props.notation,
        props.activeDialect,
        props.nlFuzzy,
        activeMeta?.toneValues,
      );
      downloadBlob(out, `hakka-ruby-${props.activeDialect}.srt`, "text/plain;charset=utf-8");
      markExportOk(
        "srt",
        locale === "en" ? "SRT exported" : locale === "zh-Hans" ? "SRT 已导出" : "SRT 已匯出",
      );
    } catch {
      setExportError(
        locale === "en"
          ? "Failed to export SRT. Please check subtitle formatting and try again."
          : locale === "zh-Hans"
            ? "SRT 导出失败，请检查字幕格式后重试。"
            : "SRT 匯出失敗，請檢查字幕格式後重試。",
      );
    }
  };

  const handleDownloadEpub = () => {
    try {
      const bytes = buildEpub3Bytes(
        effectiveTitle,
        activeDialectLabel,
        tokens,
        props.notation,
        props.activeDialect,
        props.nlFuzzy,
        activeMeta?.toneValues,
        locale,
      );
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      downloadBlob(buf, `hakka-ruby-${props.activeDialect}.epub`, "application/epub+zip");
      markExportOk(
        "epub",
        locale === "en" ? "EPUB downloaded" : locale === "zh-Hans" ? "EPUB 已导出" : "EPUB 已匯出",
      );
    } catch {
      setExportError(
        locale === "en"
          ? "Failed to generate EPUB. Please try again."
          : locale === "zh-Hans"
            ? "EPUB 生成失败，请重试。"
            : "EPUB 產生失敗，請重試。",
      );
    }
  };

  const trimmedCustom = customPronInput.trim();
  const customFormatHint =
    trimmedCustom && !/^[a-zA-Z']+[0-8](?:\*[0-8]?)?$/.test(trimmedCustom)
      ? locale === "en"
        ? "Tip: H++ usually uses letters + tone digit 1–8 (e.g. voi5, bod7)."
        : locale === "zh-Hans"
          ? "提示：扩展客拼通常为字母加调类数字 1–8（如 voi5、bod7）。"
          : "提示：擴展客拼通常為字母加調類數字 1–8（如 voi5、bod7）。"
      : null;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 space-y-5">
      <div className="animate-rise space-y-5">
        {/* Single-row editorial header + exports */}
        <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-paper-border pb-5">
          <div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {t.annTitle}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-ink-secondary">{t.annDesc}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              disabled={!lexicon}
              onClick={handleCopyInline}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3.5 py-2 font-medium text-ink transition-colors hover:border-paper-borderStrong disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {copiedInline ? <Check className="h-3.5 w-3.5 text-malachite" /> : <Copy className="h-3.5 w-3.5 text-ink-muted" />}
              {copiedInline ? t.copied : t.annExportInline}
            </button>
            <button
              type="button"
              disabled={!lexicon}
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3.5 py-2 font-medium text-ink transition-colors hover:border-paper-borderStrong disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exportedKind === "html" ? (
                <Check className="h-3.5 w-3.5 text-malachite" />
              ) : (
                <FileCode className="h-3.5 w-3.5 text-ink-muted" />
              )}
              {exportedKind === "html" ? t.copied : t.annExportHtml}
            </button>
            {looksLikeSrt && (
              <button
                type="button"
                disabled={!lexicon}
                onClick={handleDownloadSrt}
                className="inline-flex items-center gap-1.5 rounded-full border border-ochre/35 bg-ochre-soft px-3.5 py-2 font-medium text-ochre transition-colors hover:bg-ochre hover:text-ochre-on disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {exportedKind === "srt" ? <Check className="h-3.5 w-3.5" /> : <Subtitles className="h-3.5 w-3.5" />}
                {exportedKind === "srt"
                  ? locale === "en" ? "Exported" : locale === "zh-Hans" ? "已导出" : "已匯出"
                  : t.annExportSrt}
              </button>
            )}
            <button
              type="button"
              disabled={!lexicon}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3.5 py-2 font-medium text-ink transition-colors hover:border-paper-borderStrong disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Printer className="h-3.5 w-3.5 text-ink-muted" />
              {t.annExportPrint}
            </button>
            <button
              type="button"
              disabled={!lexicon}
              onClick={handleDownloadEpub}
              className="inline-flex items-center gap-1.5 rounded-full bg-seal px-4 py-2 font-medium text-seal-on shadow-sheet transition-colors hover:bg-seal-hover disabled:border disabled:border-paper-control disabled:bg-paper-warm disabled:text-ink-muted disabled:cursor-not-allowed"
            >
              {exportedKind === "epub" ? <Check className="h-3.5 w-3.5" /> : <BookDown className="h-3.5 w-3.5" />}
              {exportedKind === "epub"
                ? locale === "en" ? "Downloaded" : locale === "zh-Hans" ? "已下载" : "已下載"
                : t.annExportEpub}
            </button>
          </div>
        </div>

        {pendingLargeFile && (
          <div
            role="alert"
            className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ochre/35 bg-ochre-soft px-4 py-2.5 text-xs text-ochre"
          >
            <span>
              {locale === "en"
                ? `This file has ${pendingLargeFile.len.toLocaleString()} characters and may briefly slow down annotation. Load it anyway?`
                : locale === "zh-Hans"
                  ? `文本共有 ${pendingLargeFile.len.toLocaleString()} 字，注音排版可能短暂耗时，是否继续载入？`
                  : `文字共有 ${pendingLargeFile.len.toLocaleString()} 字，注音排版可能短暫耗時，是否繼續載入？`}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingLargeFile(null)}
                className="rounded-full border border-ochre/35 bg-paper-elevated px-3 py-1 text-ink-secondary hover:text-ink"
              >
                {locale === "en" ? "Cancel" : "取消"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const file = pendingLargeFile;
                  setText(file.content);
                  setActiveSample("");
                  setIsSrtMode(file.isSrt);
                  setIndexOverrides({});
                  setPendingLargeFile(null);
                }}
                className="rounded-full bg-ochre px-3 py-1 font-medium text-ochre-on hover:opacity-90"
              >
                {locale === "en" ? "Load file" : locale === "zh-Hans" ? "继续载入" : "繼續載入"}
              </button>
            </div>
          </div>
        )}

        {(copyError || fileError || exportError) && (
          <div
            role="alert"
            className="no-print flex items-center justify-between gap-3 rounded-lg border border-seal/35 bg-seal-soft px-4 py-2.5 text-xs text-seal"
          >
            <span>{exportError || fileError || t.copyFailed}</span>
            <button
              type="button"
              onClick={() => {
                setFileError(null);
                setCopyError(false);
                setExportError(null);
              }}
              className="shrink-0 underline underline-offset-2"
            >
              {t.closeLabel}
            </button>
          </div>
        )}

        {/* Recessed capsule controls strip */}
        <div className="no-print flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-0.5 rounded-full border border-paper-border/80 bg-paper-warm p-0.5">
            {SAMPLES.map((s) => {
              const active = activeSample === s.labelHant;
              const label = locale === "en" ? s.labelEn : locale === "zh-Hans" ? s.labelHans : s.labelHant;
              return (
                <button
                  key={s.labelHant}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setText(s.text);
                    setActiveSample(s.labelHant);
                    setIsSrtMode(false);
                    setIndexOverrides({});
                  }}
                  className={`rounded-full px-3 py-1 transition-all border ${
                    active
                      ? "border-seal/30 bg-paper-elevated font-medium text-seal shadow-sheet"
                      : "border-transparent text-ink-secondary hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <NotationPills notation={props.notation} setNotation={props.setNotation} />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3 py-1.5 text-ink-secondary transition-colors hover:border-paper-borderStrong hover:text-ink"
          >
            <Upload className="h-3.5 w-3.5" />
            {t.annUpload}
          </button>
          <input ref={fileRef} type="file" accept=".txt,.srt,.md" className="hidden" onChange={handleFile} />

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
            <input
              type="checkbox"
              checked={showMarks}
              onChange={(e) => setShowMarks(e.target.checked)}
              className="accent-seal"
            />
            {t.annMarks}
          </label>

          {activeMeta?.hasSandhi && hasActiveSandhi(props.activeDialect) && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
              <input
                type="checkbox"
                checked={useSandhi}
                onChange={(e) => setUseSandhi(e.target.checked)}
                className="accent-indigoHakka"
              />
              {t.annSandhi}
            </label>
          )}

          <label className="ml-auto inline-flex items-center gap-2 text-ink-muted">
            <span>{locale === "en" ? "Size" : locale === "zh-Hans" ? "字号" : "字號"}</span>
            <input
              type="range"
              min={16}
              max={34}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-24 accent-seal"
            />
            <span className="w-9 text-right font-mono text-[11px] tabular-nums text-ink-secondary">
              {fontSize}px
            </span>
          </label>
        </div>

        {/* Split-pane Workbench */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Input */}
          <section className="no-print flex flex-col rounded-xl border border-paper-control/80 bg-paper-elevated">
            <div className="flex items-center justify-between border-b border-paper-border px-5 py-2.5 text-[11px] text-ink-muted">
              <label htmlFor="ann-source-textarea">{t.annInputLabel}</label>
              <span className="font-mono tabular-nums">
                {Array.from(text).length}{" "}
                {locale === "en" ? "chars" : "字"}
              </span>
            </div>
            <textarea
              id="ann-source-textarea"
              value={text}
              onChange={(e) => {
                const next = e.target.value;
                setText(next);
                setActiveSample("");
                setIndexOverrides({});
                if (isSrtMode && parseSrt(next).length === 0) {
                  setIsSrtMode(false);
                }
              }}
              spellCheck={false}
              className="min-h-[360px] flex-1 resize-y rounded-b-xl bg-transparent p-5 font-serif text-lg leading-relaxed text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seal/50 sm:p-6"
            />
          </section>

          {/* Archival Book-Proof Preview Sheet */}
          <section className="print-sheet relative flex flex-col rounded-xl border border-paper-borderStrong bg-paper-elevated shadow-sheet">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-paper-border px-5 py-2.5 text-[11px] text-ink-muted">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="shrink-0">{t.annPreviewLabel}</span>
                <label className="inline-flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 text-ink-muted">
                    {locale === "en" ? "Title" : locale === "zh-Hans" ? "标题" : "標題"}
                  </span>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder={defaultDocTitle}
                    className="w-36 rounded border border-paper-control bg-paper px-2 py-0.5 text-[11px] text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30 sm:w-44"
                  />
                </label>
              </div>
              <div className="flex items-center gap-2.5">
                {customOverrideCount > 0 && (
                  <button
                    type="button"
                    onClick={resetOverrides}
                    className="text-[11px] text-malachite underline decoration-malachite/40 underline-offset-2 hover:text-seal"
                  >
                    {locale === "en"
                      ? `Reset custom (${customOverrideCount})`
                      : locale === "zh-Hans"
                        ? `重置自定义 (${customOverrideCount})`
                        : `重設自訂 (${customOverrideCount})`}
                  </button>
                )}
                <span className="font-medium text-ink-secondary">
                  {lexicon ? activeDialectLabel : lexiconError ? t.retryLabel : t.loadingGeneric}
                </span>
              </div>
            </div>

            <div
              ref={previewRef}
              id="ann-preview-sheet"
              className="flex-1 p-4 font-serif leading-[2.8] text-ink sm:p-8"
              style={{ fontSize: `${fontSize}px` }}
            >
              <a
                href="#ann-preview-end"
                className="no-print sr-only focus:not-sr-only focus:inline-block focus:mb-3 focus:rounded-full focus:bg-paper-warm focus:px-3 focus:py-1 focus:font-sans focus:text-xs focus:text-seal"
              >
                {locale === "en"
                  ? "Skip annotated preview"
                  : locale === "zh-Hans"
                    ? "跳过注音预览"
                    : "跳過注音預覽"}
              </a>
              <header className="hidden print:block mb-5 border-b border-black/20 pb-3">
                <h1 className="font-serif text-2xl font-bold text-black">{effectiveTitle}</h1>
                <p className="mt-1 font-sans text-xs text-black/70">
                  OpenHakka · {activeDialectLabel} · {props.notation}
                </p>
              </header>
              {lexiconError ? (
                <div
                  role="alert"
                  className="flex flex-col items-start gap-3 rounded-lg border border-seal/35 bg-seal-soft p-4 font-sans text-sm leading-normal text-seal"
                >
                  <p>{t.loadErrorLabel}</p>
                  <button
                    type="button"
                    onClick={() => setLexiconReloadSeq((n) => n + 1)}
                    className="rounded-full bg-seal px-4 py-1.5 text-xs font-medium text-seal-on hover:bg-seal-hover"
                  >
                    {t.retryLabel}
                  </button>
                </div>
              ) : !lexicon ? (
                <div className="text-sm text-ink-muted">{t.loadingLexicon}</div>
              ) : (
                (() => {
                  const CLOSE_PUNCT = /^[。，？！、；：）》」』〉】.,?!;:)]$/;
                  const interactiveTokens = tokens.filter((tk) => {
                    if (tk.char === "\n") return false;
                    const pr = formatPron(tk.pron, tk.sandhiToneValue);
                    return Boolean(pr) || IS_HAN.test(tk.char);
                  });
                  const interactivePosByIdx = new Map<number, number>();
                  interactiveTokens.forEach((tk, i) => interactivePosByIdx.set(tk.idx, i));
                  const clampedFocusPos = Math.min(
                    focusedTokPos,
                    Math.max(0, interactiveTokens.length - 1),
                  );
                  const moveTokenFocus = (nextPos: number) => {
                    if (interactiveTokens.length === 0) return;
                    const bounded = Math.max(0, Math.min(interactiveTokens.length - 1, nextPos));
                    setFocusedTokPos(bounded);
                    const el = previewRef.current?.querySelector<HTMLElement>(
                      `[data-ann-pos="${bounded}"]`,
                    );
                    el?.focus();
                  };
                  const renderToken = (tok: AnnotatedChar) => {
                    if (tok.char === "\n") return <br key={tok.idx} />;
                    const p = formatPron(tok.pron, tok.sandhiToneValue);
                    const pos = interactivePosByIdx.get(tok.idx) ?? 0;
                    const isTabStop = pos === clampedFocusPos;
                    const markClass = !showMarks
                      ? ""
                      : tok.source === "custom"
                        ? "custom-mark"
                        : tok.isPolyphone
                          ? "polyphone-mark"
                          : tok.source === "predicted"
                            ? "predicted-mark"
                            : tok.source === "oov" && IS_HAN.test(tok.char)
                              ? "oov-mark"
                              : "";
                    const openTok = () => {
                      setFocusedTokPos(pos);
                      setSelectedToken(tok);
                      setCustomPronInput(tok.pron ?? "");
                    };
                    const handleTokKeyDown = (e: React.KeyboardEvent) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openTok();
                      } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        moveTokenFocus(pos + 1);
                      } else if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        moveTokenFocus(pos - 1);
                      } else if (e.key === "Home") {
                        e.preventDefault();
                        moveTokenFocus(0);
                      } else if (e.key === "End") {
                        e.preventDefault();
                        moveTokenFocus(interactiveTokens.length - 1);
                      }
                    };
                    const tokAriaLabel = p
                      ? locale === "en"
                        ? `${tok.char}, reading ${p}${tok.isPolyphone ? ", polyphone" : ""}`
                        : locale === "zh-Hans"
                          ? `${tok.char}，读音 ${p}${tok.isPolyphone ? "，多音字" : ""}`
                          : `${tok.char}，讀音 ${p}${tok.isPolyphone ? "，多音字" : ""}`
                      : locale === "en"
                        ? `${tok.char}, unlisted`
                        : locale === "zh-Hans"
                          ? `${tok.char}，未收录`
                          : `${tok.char}，未收錄`;
                    if (!p) {
                      if (!IS_HAN.test(tok.char)) {
                        return <span key={tok.idx}>{tok.char}</span>;
                      }
                      return (
                        <span
                          key={tok.idx}
                          role="button"
                          tabIndex={isTabStop ? 0 : -1}
                          data-ann-pos={pos}
                          aria-label={tokAriaLabel}
                          className={`cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal ${markClass}`}
                          onClick={openTok}
                          onFocus={() => setFocusedTokPos(pos)}
                          onKeyDown={handleTokKeyDown}
                        >
                          {tok.char}
                        </span>
                      );
                    }
                    return (
                      <ruby
                        key={tok.idx}
                        role="button"
                        tabIndex={isTabStop ? 0 : -1}
                        data-ann-pos={pos}
                        aria-label={tokAriaLabel}
                        className={`dict-ruby mx-[1.5px] cursor-pointer rounded-sm px-[1px] transition-colors hover:bg-seal-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal ${markClass}`}
                        onClick={openTok}
                        onFocus={() => setFocusedTokPos(pos)}
                        onKeyDown={handleTokKeyDown}
                        title={
                          tok.sandhiRule
                            ? `${tok.word ? `${tok.word} · ` : ""}${tok.source} · ${tok.sandhiRule}`
                            : tok.word
                              ? `${tok.word} (${tok.source})`
                              : tok.source
                        }
                      >
                        {tok.char}
                        <rt
                          className="text-seal"
                          style={{ fontSize: `${Math.max(10, Math.round(fontSize * 0.46))}px` }}
                        >
                          {p}
                        </rt>
                      </ruby>
                    );
                  };
                  const out: ReactNode[] = [];
                  for (let i = 0; i < tokens.length; i += 1) {
                    const tok = tokens[i];
                    const next = tokens[i + 1];
                    if (tok.char !== "\n" && next && next.char !== "\n" && CLOSE_PUNCT.test(next.char)) {
                      out.push(
                        <span key={`grp-${tok.idx}`} className="inline-block whitespace-nowrap">
                          {renderToken(tok)}
                          {renderToken(next)}
                        </span>,
                      );
                      i += 1;
                    } else {
                      out.push(renderToken(tok));
                    }
                  }
                  return (
                    <>
                      {out}
                      <span id="ann-preview-end" tabIndex={-1} className="sr-only" />
                    </>
                  );
                })()
              )}
            </div>

            {showMarks && (
              <div className="no-print flex flex-wrap gap-4 border-t border-paper-border px-5 py-2.5 text-[11px] text-ink-muted">
                <span className="polyphone-mark cursor-default">
                  {locale === "en" ? "Polyphone" : locale === "zh-Hans" ? "多音字" : "多音字"}
                </span>
                <span className="predicted-mark cursor-default">
                  {locale === "en" ? "Predicted" : locale === "zh-Hans" ? "推导补字" : "推導補字"}
                </span>
                <span className="oov-mark cursor-default">
                  {locale === "en" ? "Unlisted" : locale === "zh-Hans" ? "未收录" : "未收錄"}
                </span>
                <span className="custom-mark cursor-default">
                  {locale === "en" ? "Custom" : locale === "zh-Hans" ? "已自订" : "已自訂"}
                </span>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Click-to-Disambiguate Modal (kept outside .animate-rise so fixed centering is never clipped) */}
      {selectedToken && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-4"
          onClick={() => setSelectedToken(null)}
        >
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ann-modal-title"
            className="w-full max-w-sm space-y-4 rounded-xl border border-paper-borderStrong bg-paper-elevated p-5 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-baseline gap-3">
                <span id="ann-modal-title" className="font-serif text-4xl font-semibold text-ink">
                  {selectedToken.char}
                </span>
                <div className="text-xs text-ink-muted">
                  <div>
                    {locale === "en"
                      ? selectedToken.source === "word"
                        ? "Word lexicon"
                        : selectedToken.source === "char"
                          ? "Character reading"
                          : selectedToken.source === "predicted"
                            ? "Predicted"
                            : selectedToken.source === "custom"
                              ? "Custom"
                              : "Unlisted"
                      : selectedToken.source === "word"
                        ? locale === "zh-Hans" ? "词表标注" : "詞表標注"
                        : selectedToken.source === "char"
                          ? locale === "zh-Hans" ? "单字读音" : "單字讀音"
                          : selectedToken.source === "predicted"
                            ? locale === "zh-Hans" ? "推导补字" : "推導補字"
                            : selectedToken.source === "custom"
                              ? locale === "zh-Hans" ? "已自订" : "已自訂"
                              : locale === "zh-Hans" ? "未收录" : "未收錄"}
                  </div>
                  {selectedToken.word && (
                    <div>
                      {locale === "en" ? "Word: " : locale === "zh-Hans" ? "词：" : "詞："}
                      {selectedToken.word}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => props.navigate(`/char/${encodeURIComponent(selectedToken.char)}`)}
                className="rounded-full border border-paper-border px-2.5 py-1 text-xs text-ink-secondary hover:border-seal hover:text-seal transition-colors"
              >
                {t.annOpenDict} ↗
              </button>
            </div>

            {selectedToken.candidates.length > 0 && (
              <div className="divide-y divide-paper-border overflow-hidden rounded-lg border border-paper-border">
                {selectedToken.candidates.map((cand) => (
                  <div
                    key={cand}
                    className="flex items-center justify-between gap-2 bg-paper/50 px-3 py-2 text-sm"
                  >
                    <span className="font-ipa font-semibold text-seal">
                      {formatPron(cand)}
                      {props.notation !== "hpp" && (
                        <span className="ml-2 font-mono text-[11px] font-normal text-ink-muted">
                          ({cand})
                        </span>
                      )}
                    </span>
                    <div className="flex gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => applyOne(selectedToken, cand)}
                        className="min-h-[36px] sm:min-h-[28px] rounded-full border border-paper-border bg-paper-elevated px-2.5 py-1.5 sm:py-0.5 hover:border-seal hover:text-seal"
                      >
                        {t.annApplyOne}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAll(selectedToken, cand)}
                        className="min-h-[36px] sm:min-h-[28px] rounded-full bg-seal px-2.5 py-1.5 sm:py-0.5 text-seal-on hover:bg-seal-hover"
                      >
                        {t.annApplyAll}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (trimmedCustom) applyOne(selectedToken, trimmedCustom);
              }}
              className="space-y-2"
            >
              <input
                type="text"
                value={customPronInput}
                onChange={(e) => setCustomPronInput(e.target.value)}
                placeholder={t.annCustomPlaceholder}
                aria-label={t.annCustomPlaceholder}
                className="w-full rounded-full border border-paper-control bg-paper px-3 py-1.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
              />
              {customFormatHint && (
                <p className="px-1 text-[11px] text-ochre">{customFormatHint}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={!trimmedCustom}
                  className="rounded-full border border-paper-border bg-paper-elevated px-3 py-1 text-xs disabled:opacity-40 hover:border-seal hover:text-seal"
                >
                  {t.annApplyOne}
                </button>
                <button
                  type="button"
                  disabled={!trimmedCustom}
                  onClick={() => applyAll(selectedToken, trimmedCustom)}
                  className="rounded-full bg-seal px-3 py-1 text-xs font-medium text-seal-on disabled:opacity-40 hover:bg-seal-hover"
                >
                  {t.annApplyAll}
                </button>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2 pt-1">
              {selectedToken.source === "custom" ? (
                <button
                  type="button"
                  onClick={() => revertTokenOverride(selectedToken)}
                  className="rounded-full border border-paper-border px-3 py-1 text-xs text-malachite hover:border-seal hover:text-seal"
                >
                  {locale === "en"
                    ? "Revert to default"
                    : locale === "zh-Hans"
                      ? "恢复默认"
                      : "恢復預設"}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedToken(null)}
                className="rounded-full px-3 py-1 text-xs text-ink-secondary hover:bg-paper-warm"
              >
                {t.closeLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
