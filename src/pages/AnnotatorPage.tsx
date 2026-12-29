import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { BookDown, Check, Copy, FileCode, Printer, Subtitles, Upload } from "lucide-react";
import type { AnnotatorLexicon, Manifest, NotationMode } from "../types";
import { loadAnnotatorLexicon } from "../engine/dataLoader";
import { type AnnotatedChar, annotateText } from "../engine/annotator";
import { formatHppSyllable, hasActiveSandhi } from "../engine/phonology";
import { loadAnnotatorOverrides, saveAnnotatorOverrides } from "../engine/userStorage";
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
  const defaultDocTitle =
    locale === "en" ? "Annotated Hakka Text" : locale === "zh-Hans" ? "客家话注音文稿" : "客家話注音文稿";
  const [text, setText] = useState(props.initialText || SAMPLES[0].text);
  const [docTitle, setDocTitle] = useState("");
  const [activeSample, setActiveSample] = useState<string>(props.initialText ? "" : SAMPLES[0].labelHant);
  const [lexicon, setLexicon] = useState<AnnotatorLexicon | null>(null);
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
  const [isSrtMode, setIsSrtMode] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (props.initialText) {
      setText(props.initialText);
      setActiveSample("");
    }
  }, [props.initialText]);

  useEffect(() => {
    let alive = true;
    setLexicon(null);
    setIndexOverrides({});
    setSelectedToken(null);
    setGlobalOverrides(loadAnnotatorOverrides(props.activeDialect));
    loadAnnotatorLexicon(props.activeDialect)
      .then((lex) => {
        if (alive) setLexicon(lex);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [props.activeDialect]);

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
    if (!file) return;
    file.text().then((content) => {
      setText(content);
      setActiveSample("");
      setIsSrtMode(file.name.toLowerCase().endsWith(".srt"));
      setIndexOverrides({});
    });
    e.target.value = "";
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

  const resetOverrides = () => {
    setGlobalOverrides({});
    setIndexOverrides({});
    saveAnnotatorOverrides(props.activeDialect, {});
  };

  const effectiveTitle = docTitle.trim() || defaultDocTitle;
  const activeDialectLabel = activeMeta ? formatDialectName(activeMeta, locale) : props.activeDialect;
  const customOverrideCount = Object.keys(globalOverrides).length;

  const handleCopyInline = () => {
    const out = exportInlinePlain(tokens, props.notation, props.activeDialect, props.nlFuzzy, activeMeta?.toneValues);
    navigator.clipboard?.writeText(out).catch(() => {});
    setCopiedInline(true);
    setTimeout(() => setCopiedInline(false), 1600);
  };

  const handleDownloadHtml = () => {
    const html = exportStandaloneHtml(
      effectiveTitle,
      activeDialectLabel,
      tokens,
      props.notation,
      props.activeDialect,
      props.nlFuzzy,
      activeMeta?.toneValues,
    );
    downloadBlob(html, `hakka-ruby-${props.activeDialect}.html`, "text/html;charset=utf-8");
  };

  const handleDownloadSrt = () => {
    if (!lexicon) return;
    const cues = parseSrt(text);
    const out = exportAnnotatedSrt(
      cues,
      (line) => annotateText(line, lexicon, { nlFuzzy: props.nlFuzzy, sandhi: useSandhi, globalOverrides }),
      props.notation,
      props.activeDialect,
      props.nlFuzzy,
      activeMeta?.toneValues,
    );
    downloadBlob(out, `hakka-ruby-${props.activeDialect}.srt`, "text/plain;charset=utf-8");
  };

  const handleDownloadEpub = () => {
    const bytes = buildEpub3Bytes(
      effectiveTitle,
      activeDialectLabel,
      tokens,
      props.notation,
      props.activeDialect,
      props.nlFuzzy,
      activeMeta?.toneValues,
    );
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    downloadBlob(buf, `hakka-ruby-${props.activeDialect}.epub`, "application/epub+zip");
  };

  return (
    <div className="mx-auto max-w-[1220px] px-4 py-8 sm:px-6 space-y-5">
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
              onClick={handleCopyInline}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3.5 py-2 font-medium text-ink transition-colors hover:border-paper-borderStrong"
            >
              {copiedInline ? <Check className="h-3.5 w-3.5 text-malachite" /> : <Copy className="h-3.5 w-3.5 text-ink-muted" />}
              {copiedInline ? t.copied : t.annExportInline}
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3.5 py-2 font-medium text-ink transition-colors hover:border-paper-borderStrong"
            >
              <FileCode className="h-3.5 w-3.5 text-ink-muted" />
              {t.annExportHtml}
            </button>
            {looksLikeSrt && (
              <button
                type="button"
                onClick={handleDownloadSrt}
                className="inline-flex items-center gap-1.5 rounded-full border border-ochre/35 bg-ochre-soft px-3.5 py-2 font-medium text-ochre transition-colors hover:bg-ochre hover:text-white"
              >
                <Subtitles className="h-3.5 w-3.5" />
                {t.annExportSrt}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-elevated px-3.5 py-2 font-medium text-ink transition-colors hover:border-paper-borderStrong"
            >
              <Printer className="h-3.5 w-3.5 text-ink-muted" />
              {t.annExportPrint}
            </button>
            <button
              type="button"
              onClick={handleDownloadEpub}
              className="inline-flex items-center gap-1.5 rounded-full bg-seal px-4 py-2 font-medium text-white shadow-sheet transition-colors hover:bg-seal-hover"
            >
              <BookDown className="h-3.5 w-3.5" />
              {t.annExportEpub}
            </button>
          </div>
        </div>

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
            <span>{locale === "en" ? "Size" : "字號"}</span>
            <input
              type="range"
              min={16}
              max={34}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-24 accent-seal"
            />
          </label>
        </div>

        {/* Split-pane Workbench */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Input */}
          <section className="no-print flex flex-col rounded-xl border border-paper-border bg-paper-elevated">
            <div className="flex items-center justify-between border-b border-paper-border px-5 py-2.5 text-[11px] text-ink-muted">
              <span>{t.annInputLabel}</span>
              <span className="font-mono">{Array.from(text).length} chars</span>
            </div>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setActiveSample("");
                setIndexOverrides({});
              }}
              spellCheck={false}
              className="min-h-[360px] flex-1 resize-y bg-transparent p-5 font-serif text-lg leading-relaxed text-ink focus:outline-none sm:p-6"
            />
          </section>

          {/* Archival Book-Proof Preview Sheet */}
          <section className="print-sheet relative flex flex-col rounded-xl border border-paper-borderStrong bg-paper-elevated shadow-sheet">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-paper-border px-5 py-2.5 text-[11px] text-ink-muted">
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0">{t.annPreviewLabel}</span>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder={defaultDocTitle}
                  aria-label={locale === "en" ? "Export title" : locale === "zh-Hans" ? "导出标题" : "匯出標題"}
                  className="w-36 rounded border border-paper-border bg-paper px-2 py-0.5 text-[11px] text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none sm:w-44"
                />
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
                  {lexicon ? activeDialectLabel : locale === "en" ? "Loading…" : "載入中…"}
                </span>
              </div>
            </div>

            <div
              className="flex-1 p-7 font-serif leading-[2.8] text-ink sm:p-8"
              style={{ fontSize: `${fontSize}px` }}
            >
              {!lexicon ? (
                <div className="text-sm text-ink-muted">Loading lexicon…</div>
              ) : (
                tokens.map((tok) => {
                  if (tok.char === "\n") return <br key={tok.idx} />;
                  const p = formatPron(tok.pron, tok.sandhiToneValue);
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
                  if (!p) {
                    if (!IS_HAN.test(tok.char)) {
                      return <span key={tok.idx}>{tok.char}</span>;
                    }
                    return (
                      <span
                        key={tok.idx}
                        className={markClass}
                        onClick={() => {
                          setSelectedToken(tok);
                          setCustomPronInput("");
                        }}
                      >
                        {tok.char}
                      </span>
                    );
                  }
                  return (
                    <ruby
                      key={tok.idx}
                      className={`dict-ruby mx-[1.5px] cursor-pointer rounded-sm px-[1px] transition-colors hover:bg-seal-soft ${markClass}`}
                      onClick={() => {
                        setSelectedToken(tok);
                        setCustomPronInput(tok.pron ?? "");
                      }}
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
                        className="text-seal/90"
                        style={{ fontSize: `${Math.max(10, Math.round(fontSize * 0.46))}px` }}
                      >
                        {p}
                      </rt>
                    </ruby>
                  );
                })
              )}
            </div>

            {showMarks && (
              <div className="no-print flex flex-wrap gap-4 border-t border-paper-border px-5 py-2.5 text-[11px] text-ink-muted">
                <span className="border-b-[1.5px] border-dotted border-seal">
                  {locale === "en" ? "Polyphone" : locale === "zh-Hans" ? "多音字" : "多音字"}
                </span>
                <span className="border-b-[1.5px] border-dotted border-ochre">
                  {locale === "en" ? "Predicted" : locale === "zh-Hans" ? "推导补字" : "推導補字"}
                </span>
                <span className="border-b-[1.5px] border-dashed border-ink-muted">
                  {locale === "en" ? "Unlisted" : locale === "zh-Hans" ? "未收录" : "未收錄"}
                </span>
                <span className="border-b-[1.5px] border-solid border-malachite">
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
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm space-y-4 rounded-xl border border-paper-borderStrong bg-paper-elevated p-5 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-baseline gap-3">
                <span className="font-serif text-4xl font-semibold text-ink">{selectedToken.char}</span>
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
                        className="rounded-full border border-paper-border bg-paper-elevated px-2.5 py-0.5 hover:border-seal hover:text-seal"
                      >
                        {t.annApplyOne}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAll(selectedToken, cand)}
                        className="rounded-full bg-seal px-2.5 py-0.5 text-white hover:bg-seal-hover"
                      >
                        {t.annApplyAll}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={customPronInput}
                onChange={(e) => setCustomPronInput(e.target.value)}
                placeholder={t.annCustomPlaceholder}
                className="flex-1 rounded-full border border-paper-border bg-paper px-3 py-1.5 font-mono text-xs text-ink focus:border-seal focus:outline-none"
              />
              <button
                type="button"
                disabled={!customPronInput.trim()}
                onClick={() => applyOne(selectedToken, customPronInput.trim())}
                className="rounded-full border border-paper-border bg-paper-elevated px-3 py-1.5 text-xs disabled:opacity-40 hover:border-seal hover:text-seal"
              >
                {t.annApplyOne}
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedToken(null)}
                className="rounded-full px-3 py-1 text-xs text-ink-secondary hover:bg-paper-warm"
              >
                {locale === "en" ? "Close" : locale === "zh-Hans" ? "关闭" : "關閉"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
